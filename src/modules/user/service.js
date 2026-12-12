const { fail } = require('../../shared/helpers');
const { sequelize } = require('../../models');
const { requireUser, publicUser } = require('./account');
const { listFields, validateFields, validateProfileKeys } = require('./member-fields.service');

async function edit(userId, body, { validateAfterLookup = false } = {}) {
    if (!validateAfterLookup) validateProfileKeys(body);
    return sequelize.transaction(async (transaction) => {
        const fields = await listFields({ transaction, lock: transaction.LOCK.UPDATE });
        const account = await requireUser(userId, { transaction });
        if (validateAfterLookup) validateProfileKeys(body);
        const values = await validateFields(body, {
            partial: true,
            currentUser: account,
            fields,
            transaction,
        });
        if (!Object.keys(values).length) fail(400, '수정할 정보를 입력하세요.');
        await account.update(values, { transaction });
        return { message: '회원 정보 수정 완료', user: await publicUser(account, fields) };
    });
}

module.exports = { edit };
