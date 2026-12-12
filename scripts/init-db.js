const { sequelize, Role, User } = require('../src/models');
const { parseRequiredText, parseEmail, parseUsername } = require('../src/shared/helpers');
const { hashPassword } = require('../src/modules/auth/password');
const { migrate } = require('../database/migrate');
const { ensureFieldDefaults } = require('../src/modules/user/member-fields.service');
const { ensureProviderDefaults } = require('../src/modules/auth/login-options.service');
const {
    initializeManagementPolicy,
    lockManagementPolicy,
} = require('../src/modules/manager/management-policy.service');

async function initialize() {
    const result = await migrate();
    if (result.duplicateNicknames)
        console.warn('테이블 준비 완료. 기존 중복 닉네임의 고유 제약만 적용을 보류했습니다.');
    await ensureDefaults();
    await createInitialAdmin();
}

async function ensureDefaults() {
    await ensureFieldDefaults();
    await ensureProviderDefaults();
    await Role.findOrCreate({
        where: { code: 'admin' },
        defaults: { name: '관리자', can_manage: true },
    });
    await Role.findOrCreate({
        where: { code: 'student' },
        defaults: { name: '학생', can_manage: false },
    });
    await initializeManagementPolicy();
}

// 서버 운영자가 준비한 최초 계정만 마스터로 등록한다. 공개 회원가입과는 무관하다.
async function createInitialAdmin() {
    const { ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NICKNAME } = process.env;
    if (!ADMIN_PASSWORD || (!ADMIN_EMAIL && !ADMIN_USERNAME)) return;
    await sequelize.transaction(async (transaction) => {
        const policy = await lockManagementPolicy(transaction);
        if (policy.master_user_id !== null || (await User.count({ transaction }))) return;
        const role = await Role.findOne({ where: { code: 'admin' }, transaction });
        const admin = await User.create(
            {
                nickname: parseRequiredText(ADMIN_NICKNAME || '관리자', '닉네임', 80),
                email: ADMIN_EMAIL ? parseEmail(ADMIN_EMAIL) : null,
                username: ADMIN_USERNAME ? parseUsername(ADMIN_USERNAME) : null,
                password_hash: await hashPassword(ADMIN_PASSWORD),
                password_login_enabled: true,
                role_id: role.id,
                status: 'active',
            },
            { transaction },
        );
        await policy.update({ master_user_id: admin.id }, { transaction });
    });
}

module.exports = { initialize, ensureDefaults };
if (require.main === module)
    initialize()
        .then(() => console.log('Sequelize 매핑 준비 완료: 기존 데이터 유지'))
        .catch((error) => {
            console.error(error.original?.code || error.message);
            process.exitCode = 1;
        })
        .finally(() => sequelize.close());
