const { fail } = require('../../shared/helpers');
const { listFields, validateFields } = require('../user/member-fields.service');

async function checkAvailability({ field, value }) {
    if (field !== 'nickname') fail(404, '등록되지 않은 API입니다.');
    const fields = (await listFields()).filter(({ key }) => key === 'nickname');
    await validateFields({ nickname: value }, { fields });
    return { available: true, message: '사용할 수 있는 닉네임입니다.' };
}

module.exports = { checkAvailability };
