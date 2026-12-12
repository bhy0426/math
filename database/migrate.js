const { DataTypes, Op, fn, col, where } = require('sequelize');
const {
    sequelize,
    User,
    Lecture,
    LectureAccess,
    SocialAccount,
    Notification,
} = require('../src/models');
const { videoStatuses } = require('../src/models/courses/lecture');
const { migrateSocialAccounts } = require('./migrate-social-accounts');

async function migrate() {
    const mapping = sequelize.getQueryInterface();
    const tables = await mapping.showAllTables();
    const columns = [
        [
            'users',
            'password_login_enabled',
            { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: null },
        ],
        [
            'member_fields',
            'revision',
            { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
        ],
        ['users', 'username', { type: DataTypes.STRING(40), unique: true }],
        [
            'lectures',
            'video_status',
            { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'NO_VIDEO' },
        ],
        ['lectures', 'hls_key', { type: DataTypes.CHAR(36) }],
        [
            'boards',
            'popup_enabled',
            { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
        ],
    ];
    for (const [table, name, definition] of columns) {
        if (!tables.includes(table)) continue;
        const description = await mapping.describeTable(table);
        if (!description[name]) await mapping.addColumn(table, name, definition);
    }
    if (tables.includes('signup_codes')) {
        const { sent_at: sentAt } = await mapping.describeTable('signup_codes');
        // 첫 발송은 코드를 예약한 뒤 같은 트랜잭션에서 발송 시각을 기록한다.
        if (sentAt && !sentAt.allowNull)
            await mapping.changeColumn('signup_codes', 'sent_at', {
                type: DataTypes.DATE(3),
                allowNull: true,
            });
    }
    let duplicateNicknames = 0;
    if (tables.includes('users')) {
        const description = await mapping.describeTable('users');
        for (const [column, type] of [
            ['name', DataTypes.STRING(80)],
            ['email', DataTypes.STRING(254)],
        ])
            if (description[column] && !description[column].allowNull)
                await mapping.changeColumn('users', column, { type, allowNull: true });
        const duplicates = await User.findAll({
            attributes: ['nickname'],
            where: { nickname: { [Op.ne]: null } },
            group: ['nickname'],
            having: where(fn('COUNT', col('id')), { [Op.gt]: 1 }),
        });
        duplicateNicknames = duplicates.length;
    }
    // 기존 회원 테이블의 닉네임 제약과 나머지 테이블 준비를 독립적으로 처리한다.
    // 모델은 참조 대상(역할·회원·강좌)이 먼저 정의되어 있다.
    for (const model of Object.values(sequelize.models)) {
        if (model === User && tables.includes('users')) continue;
        if (model === Notification && tables.includes('notifications'))
            await prepareMessageReceipts(mapping);
        await model.sync();
    }
    await ensureAccessPeriodConstraint(mapping);
    await ensureVideoStatusConstraint(mapping);
    await ensureSocialIdentifierType(mapping);
    const socialAccounts = await migrateSocialAccounts();
    if (tables.includes('users') && !duplicateNicknames) {
        const indexes = await mapping.showIndex('users');
        if (!indexes.some((index) => index.name === 'users_nickname_unique'))
            await mapping.addIndex('users', ['name'], {
                name: 'users_nickname_unique',
                unique: true,
            });
    }
    await Lecture.update(
        { video_status: 'ORIGINAL' },
        { where: { video_file: { [Op.ne]: null }, video_status: 'NO_VIDEO' } },
    );
    return { duplicateNicknames, socialAccounts };
}

// 기존 공지 읽음 기록을 보존한다. 새 쪽지 원문 모델은 이 시점에 이미 준비되어 있다.
async function prepareMessageReceipts(mapping) {
    const columns = await mapping.describeTable('notifications');
    if (!columns.message_id)
        await mapping.addColumn('notifications', 'message_id', {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: true,
            references: { model: 'direct_messages', key: 'id' },
            onDelete: 'CASCADE',
        });
    if (!columns.board_id.allowNull)
        await mapping.changeColumn('notifications', 'board_id', {
            type: DataTypes.INTEGER.UNSIGNED,
            allowNull: true,
        });
}

async function ensureAccessPeriodConstraint(mapping) {
    const name = 'lecture_access_valid_period';
    const table = { tableName: 'lecture_access', schema: sequelize.config.database };
    const installed = async () => (await mapping.showConstraint(table, name)).length > 0;
    if (await installed()) return;
    if (
        await LectureAccess.findOne({
            attributes: ['user_id'],
            where: { expires_at: { [Op.lte]: col('starts_at') } },
        })
    ) {
        const error = new Error('만료일이 시작일보다 이르거나 같은 기존 시청 권한을 확인하세요.');
        error.code = 'INVALID_EXISTING_LECTURE_ACCESS_PERIOD';
        throw error;
    }
    try {
        await mapping.addConstraint('lecture_access', {
            fields: ['expires_at', 'starts_at'],
            type: 'check',
            name,
            where: { expires_at: { [Op.gt]: col('starts_at') } },
        });
    } catch (error) {
        if (!(await installed())) throw error;
    }
}

async function ensureVideoStatusConstraint(mapping) {
    const name = 'lectures_valid_video_status';
    const table = { tableName: 'lectures', schema: sequelize.config.database };
    const installed = async () => (await mapping.showConstraint(table, name)).length > 0;
    if (await installed()) return;
    if (await Lecture.count({ where: { video_status: { [Op.notIn]: videoStatuses } } })) {
        const error = new Error('기존 강의의 영상 상태를 확인하세요.');
        error.code = 'INVALID_EXISTING_VIDEO_STATUS';
        throw error;
    }
    try {
        await mapping.addConstraint('lectures', {
            fields: ['video_status'],
            type: 'check',
            name,
            where: { video_status: { [Op.in]: videoStatuses } },
        });
    } catch (error) {
        if (!(await installed())) throw error;
    }
}

// Sequelize describeTable does not return each MySQL column's collation.
// The column comment records that this one-time BINARY conversion was applied.
async function ensureSocialIdentifierType(mapping) {
    const name = 'provider_user_id';
    const expected = SocialAccount.getAttributes()[name];
    const columns = await mapping.describeTable('social_accounts');
    if (columns[name].comment === expected.comment) return;
    await mapping.changeColumn('social_accounts', name, {
        type: expected.type,
        allowNull: false,
        comment: expected.comment,
    });
}

module.exports = { migrate };
