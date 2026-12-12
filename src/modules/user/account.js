const { User, Role } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');
const { listFields, selectFields } = require('./member-fields.service');

function findUser(userId, options = {}) {
    return User.findByPk(parsePositiveInteger(userId), {
        include: { model: Role, as: 'roleRecord' },
        ...options,
    });
}

async function requireUser(userId, options) {
    const account = await findUser(userId, options);
    if (!account) fail(404, '회원이 없습니다.');
    return account;
}

async function publicUser(user, fields) {
    const value = user.get ? user.get({ plain: true }) : user;
    return {
        id: value.id,
        ...selectFields(value, fields || (await listFields())),
        status: value.status,
        roleId: value.role_id,
        role: value.roleRecord.code,
        roleName: value.roleRecord.name,
        canManage: Boolean(value.roleRecord.can_manage),
    };
}

module.exports = { findUser, requireUser, publicUser };
