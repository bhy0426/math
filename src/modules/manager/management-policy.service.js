const { sequelize, ManagementPolicy, Role, User } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');
const { canLogin, loginLinks, readLoginSettings } = require('../auth/login-options.service');

const policyId = 1;

async function isMaster(userId, options = {}) {
    if (!userId) return false;
    const policy = await ManagementPolicy.findByPk(policyId, {
        ...options,
        attributes: ['master_user_id'],
    });
    return policy?.master_user_id === userId;
}

async function lockManagementPolicy(transaction) {
    const policy = await ManagementPolicy.findByPk(policyId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
    });
    if (!policy) fail(503, '관리 정책 초기화가 필요합니다.');
    return policy;
}

async function initializeManagementPolicy(value = process.env.MASTER_USER_ID) {
    await ManagementPolicy.findOrCreate({ where: { id: policyId } });
    if (!value?.trim()) return;
    const id = parsePositiveInteger(value);
    await sequelize.transaction(async (transaction) => {
        const settings = await readLoginSettings({ transaction, lock: transaction.LOCK.SHARE });
        const policy = await lockManagementPolicy(transaction);
        if (policy.master_user_id === id) return;
        if (policy.master_user_id !== null)
            fail(409, '등록된 마스터 계정이 있습니다. 운영 설정으로 자동 교체할 수 없습니다.');
        const account = await User.findByPk(id, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        const role = account && (await Role.findByPk(account.role_id, { transaction }));
        const links = await loginLinks([id], { transaction });
        if (
            account?.status !== 'active' ||
            !role?.can_manage ||
            !canLogin(account, links.get(id) || [], settings, { admin: true })
        )
            fail(400, 'MASTER_USER_ID에는 로그인 가능한 활성 관리자 번호를 입력하세요.');
        await policy.update({ master_user_id: id }, { transaction });
    });
}

module.exports = { isMaster, lockManagementPolicy, initializeManagementPolicy };
