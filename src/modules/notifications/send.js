const { Op } = require('sequelize');
const {
    sequelize,
    Board,
    Message,
    Notification,
    User,
    Role,
    Group,
    GroupMember,
} = require('../../models');
const {
    fail,
    parseIdList,
    parsePositiveInteger,
    parseRequiredText,
} = require('../../shared/helpers');

// 공지와 직접 쪽지 모두 본문 한 건에 수신 기록만 여러 건 만든다.
async function deliver(users, source, transaction, remind = false) {
    if (!users.length) return { sentCount: 0, message: '새로 보낼 회원이 없습니다.' };
    const rows = users.map(({ id }) => ({
        ...source,
        user_id: id,
        read_at: null,
        deleted_at: null,
    }));
    const options = { transaction };
    // 명시적인 재알림은 수신함에 중복 행을 쌓지 않고 기존 공지를 새로 표시한다.
    if (remind) options.updateOnDuplicate = ['created_at', 'read_at', 'deleted_at'];
    await Notification.bulkCreate(rows, options);
    return { sentCount: users.length, message: users.length + '명에게 쪽지를 보냈습니다.' };
}

async function boardNotice(senderId, { boardId: value, remind = false }) {
    if (!['number', 'string'].includes(typeof value) || typeof remind !== 'boolean')
        fail(400, '공지 번호와 재알림 설정을 확인하세요.');
    const boardId = parsePositiveInteger(value);
    return sequelize.transaction(async (transaction) => {
        const board = await Board.findByPk(boardId, {
            attributes: ['id'],
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (!board) fail(404, '공지가 없습니다.');
        const where = { status: 'active', id: { [Op.ne]: senderId } };
        if (!remind) where['$notifications.id$'] = null;
        const users = await User.findAll({
            attributes: ['id'],
            where,
            include: {
                model: Notification,
                as: 'notifications',
                attributes: [],
                where: { board_id: boardId },
                required: false,
            },
            raw: true,
            transaction,
        });
        return deliver(users, { board_id: boardId }, transaction, remind);
    });
}

function selectedIds({ audience, groupIds, userIds }) {
    if (audience === 'all' && groupIds === undefined && userIds === undefined) return [];
    let values;
    if (audience === 'groups' && userIds === undefined) values = groupIds;
    if (audience === 'students' && groupIds === undefined) values = userIds;
    if (!Array.isArray(values) || !values.length || !values.every(Number.isSafeInteger))
        fail(400, '받는 대상을 확인하세요.');
    return parseIdList(values);
}

async function students(audience, ids, transaction) {
    const where = { status: 'active' };
    const include = [
        { model: Role, as: 'roleRecord', attributes: [], where: { can_manage: false } },
    ];
    if (audience === 'students') where.id = ids;
    if (audience === 'groups') {
        const count = await Group.count({ where: { id: ids }, transaction });
        if (count !== ids.length) fail(404, '선택한 그룹이 없습니다.');
        // 회원 기준으로 조회해 여러 그룹에 속한 학생도 한 번만 받는다.
        include.push({
            model: GroupMember,
            as: 'memberships',
            attributes: [],
            where: { group_id: ids },
        });
    }
    const users = await User.findAll({ attributes: ['id'], where, include, transaction });
    if (audience === 'students' && users.length !== ids.length) {
        const count = await User.count({ where: { id: ids }, transaction });
        if (count !== ids.length) fail(404, '선택한 회원이 없습니다.');
        fail(400, '활성 수강생만 선택하세요.');
    }
    if (!users.length) fail(400, '받을 수 있는 수강생이 없습니다.');
    return users;
}

async function directMessage(senderId, body) {
    const title = parseRequiredText(body.title, '제목');
    const content = parseRequiredText(body.content, '내용', 10000);
    const ids = selectedIds(body);
    return sequelize.transaction(async (transaction) => {
        const users = await students(body.audience, ids, transaction);
        const note = await Message.create({ title, content, sender_id: senderId }, { transaction });
        return deliver(users, { message_id: note.id }, transaction);
    });
}

module.exports = { boardNotice, directMessage };
