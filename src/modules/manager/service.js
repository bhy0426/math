const { Op } = require('sequelize');
const { sequelize, User, Role, Group, GroupMember } = require('../../models');
const { parsePositiveInteger, fail } = require('../../shared/helpers');
const { findUser, publicUser } = require('../user/account');
const { listFields } = require('../user/member-fields.service');
const profile = require('../user/service');
const { getRole } = require('./roles.service');
const { listPage } = require('../../shared/list-page');
const { lockManagementPolicy } = require('./management-policy.service');
const { canLogin, loginLinks, readLoginSettings } = require('../auth/login-options.service');

async function getUser(value) {
    const account = await findUser(value);
    if (!account) fail(404, '회원이 없습니다.');
    return publicUser(account);
}

async function groupStudentScope(query) {
    if (query.groupId === undefined) return undefined;
    const groupId = parsePositiveInteger(query.groupId);
    if (!(await Group.findByPk(groupId, { attributes: ['id'] })))
        fail(404, '회원 그룹이 없습니다.');
    const links = await GroupMember.findAll({
        where: { group_id: groupId },
        attributes: ['user_id'],
    });
    const assigned = { id: { [Op.in]: links.map((link) => link.user_id) } };
    const activeStudent = { status: 'active', '$roleRecord.can_manage$': false };
    return query.scope === 'active'
        ? { ...assigned, ...activeStudent }
        : { [Op.or]: [assigned, activeStudent] };
}

async function listUsers(query = {}) {
    const where = await groupStudentScope(query);
    const options = {
        where,
        include: { model: Role, as: 'roleRecord' },
        order: [['id', 'ASC']],
    };
    if (where && query.idsOnly === '1') {
        const users = await User.findAll({
            ...options,
            attributes: ['id'],
            include: { ...options.include, attributes: [] },
        });
        return { userIds: users.map((user) => user.id) };
    }
    const fields = await listFields();
    const page = await listPage(User, 'users', query, {
        ...options,
        attributes: ['id', 'nickname', 'username', 'role_id', 'status'],
    });
    return {
        ...page,
        users: await Promise.all(page.users.map((user) => publicUser(user, fields))),
    };
}
async function editUser(userId, body) {
    await getUser(userId);
    return profile.edit(parsePositiveInteger(userId), body);
}
async function userRole(value) {
    const user = await getUser(value);
    return { userId: user.id, roleId: user.roleId, role: user.role, roleName: user.roleName };
}

async function requireRemainingAdmin(account, changes, policy, settings, transaction) {
    const removesManagement =
        changes.remove ||
        (changes.status && changes.status !== 'active') ||
        (changes.role && !changes.role.can_manage);
    if (!removesManagement) return;
    if (policy.master_user_id === account.id)
        fail(409, '마스터 계정은 삭제·정지·승인 해제하거나 관리 권한을 회수할 수 없습니다.');
    const role = await Role.findByPk(account.role_id, { transaction });
    if (account.status !== 'active' || !role.can_manage) return;

    const managedRoles = await Role.findAll({
        attributes: ['id'],
        where: { can_manage: true },
        transaction,
    });
    const admins = await User.findAll({
        where: {
            id: { [Op.ne]: account.id },
            status: 'active',
            role_id: { [Op.in]: managedRoles.map((item) => item.id) },
        },
        transaction,
    });
    const links = await loginLinks(
        admins.map((admin) => admin.id),
        { transaction },
    );
    if (!admins.some((admin) => canLogin(admin, links.get(admin.id) || [], settings)))
        fail(409, '마지막 관리자는 삭제·정지·역할 변경할 수 없습니다.');
}

async function changeUser(value, changes) {
    const userId = parsePositiveInteger(value);
    await sequelize.transaction(async (transaction) => {
        // 로그인 설정을 먼저 읽고 관리자 변경은 정책 행에서 직렬화한다.
        const settings = await readLoginSettings({ transaction, lock: transaction.LOCK.SHARE });
        const policy = await lockManagementPolicy(transaction);
        const account = await User.findByPk(userId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (!account) fail(404, '회원이 없습니다.');
        if (changes.role?.id === account.role_id || changes.status === account.status) return;
        await requireRemainingAdmin(account, changes, policy, settings, transaction);
        if (changes.remove) await account.destroy({ transaction });
        else
            await account.update(
                {
                    ...(changes.role ? { role_id: changes.role.id } : { status: changes.status }),
                    session_version: account.session_version + 1,
                },
                { transaction },
            );
    });
}

async function changeRole(userId, body) {
    const role = await getRole(body.roleId);
    await changeUser(userId, { role });
    return { message: '회원 역할 변경 완료', user: await getUser(userId) };
}
async function changeStatus(userId, body) {
    if (!['pending', 'active', 'suspended'].includes(body.status))
        fail(400, '상태는 pending, active, suspended 중 하나입니다.');
    await changeUser(userId, { status: body.status });
    return { message: '회원 상태 변경 완료', user: await getUser(userId) };
}
async function removeUser(userId) {
    await changeUser(userId, { remove: true });
    return { message: '회원 삭제 완료' };
}
module.exports = { getUser, editUser, listUsers, userRole, changeRole, changeStatus, removeUser };
