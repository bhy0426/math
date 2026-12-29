const { Op } = require('sequelize');
const { sequelize, User, Role, Group, GroupMember, MemberNote } = require('../../models');
const { parsePositiveInteger, fail } = require('../../shared/helpers');
const { requireUser, publicUser } = require('../user/account');
const { listFields } = require('../user/member-fields.service');
const profile = require('../user/service');
const { getRole } = require('./roles.service');
const { groupRevokeStatuses } = require('./groups.service');
const { listPage } = require('../../shared/list-page');
const textFilter = require('../../shared/text-filter');
const { isMaster, lockManagementPolicy } = require('./management-policy.service');
const { canLogin, loginLinks, readLoginSettings } = require('../auth/login-options.service');

// 마스터의 DB 역할은 관리자 그대로 두고, 회원 관리 화면에 보낼 역할 이름만 마스터로 바꾼다.
async function managedUser(account, fields) {
    const user = await publicUser(account, fields);
    if (await isMaster(user.id)) return { ...user, isMaster: true, roleName: '마스터' };
    return { ...user, isMaster: false };
}

async function getUser(value) {
    return managedUser(await requireUser(value));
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
    const studentRole = { '$roleRecord.can_manage$': false };
    if (query.scope === 'access')
        return { ...assigned, ...studentRole, status: { [Op.in]: groupRevokeStatuses } };
    const activeStudent = { ...studentRole, status: 'active' };
    return query.scope === 'active'
        ? { ...assigned, ...activeStudent }
        : { [Op.or]: [assigned, activeStudent] };
}

// 기존 그룹 범위에 상태·검색어 조건을 더한 뒤 페이지를 나눈다.
function memberFilter({ status, q = '' }, scope, fields, includeNote) {
    const conditions = scope ? [scope] : [];
    if (status !== undefined) {
        if (!User.getAttributes().status.type.values.includes(status))
            fail(400, '회원 상태를 확인하세요.');
        conditions.push({ status });
    }
    if (typeof q !== 'string' || q.length > 160) fail(400, '검색어는 160자까지 입력하세요.');
    if (q.trim()) {
        const columns = fields
            .filter((field) => field.enabled)
            .map(({ key }) => User.name + '.' + User.getAttributes()[key].field);
        if (includeNote) columns.push('managerNote.note');
        conditions.push(textFilter(q.trim(), columns));
    }
    return { [Op.and]: conditions };
}

// 회원 목록을 한 가지 기준으로 정렬한다. direction은 asc(오름차순) 또는 desc(내림차순)이다.
// 이름·비고가 비어 있는 회원은 어느 방향이든 맨 뒤에 둔다. 값이 같은 회원끼리는 회원 번호순으로 둔다.
function memberOrder({ sort, direction = 'asc' }, fields, includeNote) {
    if (!['asc', 'desc'].includes(direction)) fail(400, '정렬 방향을 확인하세요.');
    const forward = direction === 'asc' ? 'ASC' : 'DESC';
    const backward = direction === 'asc' ? 'DESC' : 'ASC';
    const byId = ['id', 'ASC'];
    if (sort === undefined) return [byId];
    if (sort === 'role') {
        // 오름차순에서는 관리자 역할을 먼저 두고 같은 역할끼리 모은다.
        return [['roleRecord', 'can_manage', backward], ['roleRecord', 'id', forward], byId];
    }
    if (sort === 'status') {
        // User 모델에 적힌 상태 순서(승인 대기 → 승인 → 정지)를 따른다.
        return [['status', forward], byId];
    }
    if (sort === 'name') {
        // 화면에 보이는 이름처럼 닉네임이 없으면 아이디를 쓴다.
        const names = ['nickname', 'username']
            .filter((key) => fields.some((field) => field.key === key && field.enabled))
            .map((key) => sequelize.col(User.name + '.' + User.getAttributes()[key].field));
        if (!names.length) return [byId];
        const name = sequelize.fn('COALESCE', ...names, null);
        return [[sequelize.fn('ISNULL', name), 'ASC'], [name, forward], byId];
    }
    if (sort === 'note' && includeNote) {
        const note = sequelize.col('managerNote.note');
        return [[sequelize.fn('ISNULL', note), 'ASC'], [note, forward], byId];
    }
    fail(400, '정렬 기준을 확인하세요.');
}

async function listUsers(query = {}) {
    const scope = await groupStudentScope(query);
    const idsOnly = scope && query.idsOnly === '1';
    const includeNote = !scope && query.includeNote === '1';
    // 회원 관리 화면에서는 아이디 로그인을 꺼도 기존 아이디를 조회할 수 있다.
    // 회원 본인·그룹·쪽지 화면의 표시 설정과 회원 정보 수정 규칙은 그대로 유지한다.
    const enabled = idsOnly && !query.q ? [] : await listFields();
    const fields = includeNote
        ? enabled.map((field) => (field.key === 'username' ? { ...field, enabled: true } : field))
        : enabled;
    const options = {
        where: memberFilter(query, scope, fields, includeNote),
        include: { model: Role, as: 'roleRecord' },
        order: memberOrder(query, fields, includeNote),
    };
    if (idsOnly) {
        const users = await User.findAll({
            ...options,
            attributes: ['id'],
            include: { ...options.include, attributes: [] },
        });
        return { userIds: users.map((user) => user.id) };
    }
    if (includeNote)
        options.include = [options.include, { association: 'managerNote', attributes: ['note'] }];
    const page = await listPage(User, 'users', query, {
        ...options,
        attributes: ['id', 'nickname', 'username', 'role_id', 'status'],
    });
    return {
        ...page,
        users: await Promise.all(
            page.users.map(async (user) => ({
                ...(await managedUser(user, fields)),
                ...(includeNote && { note: user.managerNote?.note ?? '' }),
            })),
        ),
    };
}

async function saveNote(userId, body) {
    const id = parsePositiveInteger(userId);
    if (typeof body?.note !== 'string' || Object.keys(body).length !== 1 || body.note.length > 500)
        fail(400, '비고는 500자 이내의 문장으로 입력하세요.');
    const note = body.note.trim();
    await sequelize.transaction(async (transaction) => {
        const member = await User.findByPk(id, {
            attributes: ['id'],
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (!member) fail(404, '회원이 없습니다.');
        if (note) await MemberNote.upsert({ user_id: id, note }, { transaction });
        else await MemberNote.destroy({ where: { user_id: id }, transaction });
    });
    return { message: note ? '비고를 저장했습니다.' : '비고를 지웠습니다.' };
}

async function editUser(userId, body, actorId) {
    const id = parsePositiveInteger(userId);
    if (id !== actorId && (await isMaster(id)))
        fail(403, '마스터의 회원 정보는 본인만 수정할 수 있습니다.');
    return profile.edit(id, body, { validateAfterLookup: true });
}
async function userRole(value) {
    const account = await requireUser(value, { attributes: ['id', 'role_id'] });
    return {
        userId: account.id,
        roleId: account.role_id,
        role: account.roleRecord.code,
        roleName: account.roleRecord.name,
    };
}

async function requireRemainingAdmin(account, changes, policy, settings, transaction) {
    if (changes.role && policy.master_user_id === account.id)
        fail(409, '마스터 계정의 역할은 변경할 수 없습니다.');
    const removesManagement =
        changes.remove ||
        (changes.status && changes.status !== 'active') ||
        (changes.role && !changes.role.can_manage);
    if (!removesManagement) return;
    if (policy.master_user_id === account.id)
        fail(409, '마스터 계정은 삭제·정지·승인 해제할 수 없습니다.');
    if (account.status !== 'active' || !account.roleRecord.can_manage) return;

    const admins = await User.findAll({
        where: { id: { [Op.ne]: account.id }, status: 'active' },
        include: {
            model: Role,
            as: 'roleRecord',
            required: true,
            where: { can_manage: true },
            attributes: [],
        },
        transaction,
    });
    const links = await loginLinks(
        admins.map((admin) => admin.id),
        { transaction },
    );
    if (
        !admins.some((admin) =>
            canLogin(admin, links.get(admin.id) || [], settings, { admin: true }),
        )
    )
        fail(409, '마지막 관리자는 삭제·정지·역할 변경할 수 없습니다.');
}

async function changeUser(value, changes) {
    const userId = parsePositiveInteger(value);
    await sequelize.transaction(async (transaction) => {
        // 로그인 설정을 먼저 읽고 관리자 변경은 정책 행에서 직렬화한다.
        const settings = await readLoginSettings({ transaction, lock: transaction.LOCK.SHARE });
        const policy = await lockManagementPolicy(transaction);
        const account = await User.findByPk(userId, {
            include: { model: Role, as: 'roleRecord', attributes: ['can_manage'] },
            transaction,
            lock: transaction.LOCK.UPDATE,
        });
        if (!account) fail(404, '회원이 없습니다.');
        if (changes.role?.id === account.role_id || changes.status === account.status) return;
        await requireRemainingAdmin(account, changes, policy, settings, transaction);
        const losingAdmin =
            account.status === 'active' &&
            account.roleRecord.can_manage &&
            changes.role?.can_manage === false;
        if (changes.status === 'active' || losingAdmin) {
            const links = (await loginLinks([account.id], { transaction })).get(account.id) || [];
            if (
                !canLogin(account, links, settings, {
                    allowLegacyPassword: true,
                    admin: !losingAdmin && account.roleRecord.can_manage,
                })
            )
                fail(409, '변경 후 사용할 수 있는 로그인 수단이 필요합니다.');
        }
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
module.exports = {
    getUser,
    editUser,
    listUsers,
    saveNote,
    userRole,
    changeRole,
    changeStatus,
    removeUser,
};
