const { Op } = require('sequelize');
const { MemberField, SocialAccount } = require('../../models');
const { fail } = require('../../shared/helpers');
const { kakaoConfig, googleConfig } = require('./social.config');
const { hasPasswordDigest } = require('./password');
const { readMemberFieldSettings } = require('../user/member-fields.service');

const definitions = [
    { key: 'kakao', label: '카카오', config: kakaoConfig },
    { key: 'google', label: '구글', config: googleConfig },
];

async function ensureProviderDefaults() {
    await MemberField.bulkCreate(
        definitions.map(({ key }) => ({ key: key + '_login', enabled: true, revision: 0 })),
        { ignoreDuplicates: true },
    );
}

async function listProviderOptions(options = {}) {
    const rows = await MemberField.findAll({
        ...options,
        where: { key: { [Op.in]: definitions.map(({ key }) => key + '_login') } },
        order: [['key', 'ASC']],
    });
    return providerOptionsFromRows(rows);
}

function providerOptionsFromRows(rows) {
    return definitions.map(({ key, label, config: readConfig }) => {
        const row = rows.find((item) => item.key === key + '_login');
        const config = readConfig();
        const enabled = row?.enabled ?? true;
        return {
            key,
            label,
            enabled,
            configured: config.configured,
            available: enabled && config.configured,
            revision: row?.revision ?? 0,
            config,
        };
    });
}

function publicProviders(providers) {
    return providers.map(({ config, ...provider }) => provider);
}

function validateProviderSettings(body, current) {
    if (body.providers === undefined) return current.map(({ key, enabled }) => ({ key, enabled }));
    if (!Array.isArray(body.providers) || body.providers.length !== definitions.length)
        fail(400, '카카오·구글 로그인 설정을 모두 보내세요.');
    const keys = new Set();
    for (const item of body.providers) {
        if (
            !item ||
            !definitions.some(({ key }) => key === item.key) ||
            keys.has(item.key) ||
            typeof item.enabled !== 'boolean'
        )
            fail(400, '올바르지 않은 소셜 로그인 설정입니다.');
        keys.add(item.key);
    }
    return definitions.map(({ key }) => ({
        key,
        enabled: body.providers.find((item) => item.key === key).enabled,
    }));
}

async function requireProvider(name, options = {}) {
    const provider = (await listProviderOptions(options)).find(({ key }) => key === name);
    if (!provider?.enabled) fail(404, '등록되지 않은 API입니다.');
    if (!provider.configured) fail(503, `${provider.label} 로그인을 현재 이용할 수 없습니다.`);
    return provider;
}

function proofMatches(provider, proof) {
    return Boolean(
        provider?.available &&
        proof &&
        proof.revision === provider.revision &&
        proof.appKeyHash === provider.config.appKeyHash &&
        proof.expiresAt > Date.now(),
    );
}

async function requireProviderProof(name, proof, options = {}) {
    const provider = await requireProvider(name, options);
    if (!proofMatches(provider, proof))
        fail(400, '로그인 설정이 변경되었거나 인증이 만료되었습니다. 다시 인증하세요.');
    return provider;
}

// 기존 소셜 가입의 임의 비밀번호는 사용자가 아는 비밀번호로 간주하지 않는다.
function canUsePassword(account, hasSocialConnection) {
    return (
        account.password_login_enabled === true ||
        (account.password_login_enabled == null && !hasSocialConnection)
    );
}

function canLogin(
    account,
    links,
    settings,
    { allowLegacyPassword = false, admin = account.roleRecord?.can_manage } = {},
) {
    const passwordAllowed = allowLegacyPassword
        ? account.password_login_enabled !== false
        : canUsePassword(account, links.length > 0);
    const password = passwordAllowed && hasPasswordDigest(account.password_hash);
    // 일반 회원의 비밀번호 로그인은 아이디·이메일 모두 아이디 스위치를 따른다.
    const passwordEnabled =
        admin || settings.fields.some((field) => field.key === 'username' && field.enabled);
    if (
        password &&
        passwordEnabled &&
        (account.username || (settings.legacyEmail && account.email))
    )
        return true;
    return settings.providers.some(
        (provider) =>
            provider.available &&
            links.some(
                (link) =>
                    link.provider === provider.key &&
                    link.app_key_hash === provider.config.appKeyHash,
            ),
    );
}

async function readLoginSettings(options) {
    const { rows, fields, legacyEmail } = await readMemberFieldSettings(options);
    return { fields, providers: providerOptionsFromRows(rows), legacyEmail };
}

async function loginLinks(userIds, options) {
    const links = await SocialAccount.findAll({
        ...options,
        where: { user_id: { [Op.in]: userIds } },
    });
    const byUser = new Map();
    for (const link of links) {
        if (!byUser.has(link.user_id)) byUser.set(link.user_id, []);
        byUser.get(link.user_id).push(link);
    }
    return byUser;
}

module.exports = {
    ensureProviderDefaults,
    listProviderOptions,
    publicProviders,
    validateProviderSettings,
    requireProvider,
    requireProviderProof,
    proofMatches,
    canLogin,
    readLoginSettings,
    loginLinks,
};
