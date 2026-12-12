const { MemberField, User } = require('../../models');
const { Op } = require('sequelize');
const { fail, parseRequiredText, parseUsername } = require('../../shared/helpers');

const definitions = [
    { key: 'username', label: '아이디', validate: parseUsername },
    {
        key: 'nickname',
        label: '닉네임',
        validate: (value) => parseRequiredText(value, '닉네임', 80),
    },
];

function isEnabled(row) {
    return row?.enabled ?? true;
}

async function readMemberFieldSettings(options = {}) {
    const rows = await MemberField.findAll({ ...options, order: [['key', 'ASC']] });
    const fields = definitions.map(({ key, label }) => ({
        key,
        label,
        enabled: key === 'nickname' || isEnabled(rows.find((row) => row.key === key)),
    }));
    return { rows, fields, legacyEmail: isEnabled(rows.find((row) => row.key === 'email')) };
}

async function listFields(options) {
    return (await readMemberFieldSettings(options)).fields;
}

// 이미 저장된 이메일을 로그인 정보로 쓰던 계정의 호환 경로다.
async function legacyEmailLoginEnabled(options = {}) {
    return isEnabled(await MemberField.findByPk('email', options));
}

async function ensureFieldDefaults() {
    // 저장된 스위치는 유지하고 새 DB에만 기본 행을 채워 가입·회원 수정이 같은 행을 잠글 수 있게 한다.
    await MemberField.bulkCreate(
        definitions.map(({ key }) => ({ key, enabled: true })),
        {
            ignoreDuplicates: true,
        },
    );
}

function validateFieldSettings(body) {
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        !Array.isArray(body.fields) ||
        body.fields.length !== definitions.length
    )
        fail(400, '아이디·닉네임 설정을 모두 보내세요.');
    const keys = new Set();
    for (const field of body.fields) {
        if (
            !field ||
            typeof field !== 'object' ||
            !definitions.some((row) => row.key === field.key) ||
            keys.has(field.key) ||
            typeof field.enabled !== 'boolean'
        )
            fail(400, '올바르지 않은 회원 항목 설정입니다.');
        keys.add(field.key);
    }
    if (!body.fields.some((field) => field.key === 'nickname' && field.enabled))
        fail(400, '신규 가입에 사용하는 닉네임은 끌 수 없습니다.');
    const fields = definitions.map(({ key, label }) => ({
        key,
        label,
        enabled: body.fields.find((field) => field.key === key).enabled,
    }));
    return fields;
}

function validateProfileKeys(body) {
    if (Object.keys(body).some((key) => !definitions.some((field) => field.key === key)))
        fail(400, '입력 항목을 확인하고 다시 제출하세요.');
}

async function validateFields(body, { partial = false, currentUser, fields, transaction } = {}) {
    fields ??= await listFields({ transaction });
    const values = {};
    for (const field of fields) {
        const value = readMemberField(body, field, partial);
        if (value === undefined) continue;
        await requireUniqueField(field, value, currentUser, transaction);
        values[field.key] = value;
    }
    return values;
}

function readMemberField(body, field, partial) {
    const value = body[field.key];
    if (!field.enabled) {
        if (value !== undefined) fail(400, '입력 항목을 확인하고 다시 제출하세요.');
        return;
    }
    if (partial && value === undefined) return;
    const rule = definitions.find(({ key }) => key === field.key);
    return rule.validate(value);
}

async function requireUniqueField(field, value, currentUser, transaction) {
    if (value === currentUser?.[field.key]) return;
    const where = { [field.key]: value };
    if (currentUser) where.id = { [Op.ne]: currentUser.id };
    if (await User.findOne({ attributes: ['id'], where, transaction }))
        fail(409, `이미 사용 중인 ${field.label}입니다.`);
}

function selectFields(value, fields) {
    return Object.fromEntries(
        fields.filter((field) => field.enabled).map(({ key }) => [key, value[key] ?? null]),
    );
}

module.exports = {
    ensureFieldDefaults,
    listFields,
    readMemberFieldSettings,
    legacyEmailLoginEnabled,
    validateFieldSettings,
    validateProfileKeys,
    validateFields,
    selectFields,
};
