const { Op } = require('sequelize');
const {
    sequelize,
    MemberField,
    User,
    Role,
    SocialAccount,
    SignupCode,
    PasswordReset,
} = require('../../models');
const { fail } = require('../../shared/helpers');
const { listFields, validateFieldSettings } = require('../user/member-fields.service');
const {
    listProviderOptions,
    publicProviders,
    validateProviderSettings,
    canUsePassword,
} = require('../auth/login-options.service');
const { canSendResetEmail } = require('../mail/transport');
const { cancelVerification } = require('../mail/sender.service');

async function readSettings() {
    return sequelize.transaction(async (transaction) => ({
        fields: await listFields({ transaction }),
        providers: publicProviders(await listProviderOptions({ transaction })),
    }));
}

// 설정 행 → 회원 행 순서로 잠근다. 기존에 가능한 마지막 로그인 수단을 제거하지 않는다.
async function checkRemainingLogin(current, next, transaction, actorId) {
    const users = await User.findAll({
        where: { status: { [Op.in]: ['active', 'pending'] } },
        include: { model: Role, as: 'roleRecord' },
        order: [['id', 'ASC']],
        transaction,
        lock: transaction.LOCK.UPDATE,
    });
    const links = await SocialAccount.findAll({ transaction });
    const resets = await PasswordReset.findAll({
        where: { used_at: null, expires_at: { [Op.gt]: new Date() } },
        attributes: ['user_id'],
        transaction,
    });
    const actor = users.find((account) => account.id === actorId);
    if (actorId && (!actor || actor.status !== 'active' || !actor.roleRecord.can_manage))
        fail(403, '관리자만 변경할 수 있습니다.');
    function canLogin(account, settings) {
        const accounts = links.filter((link) => link.user_id === account.id);
        if (
            account.email &&
            resets.some((reset) => reset.user_id === account.id) &&
            settings.fields.some((field) => field.key === 'email' && field.enabled)
        )
            return true;
        const password = canUsePassword(account, accounts.length > 0) && account.password_hash;
        if (
            password &&
            settings.fields.some(
                (field) =>
                    ['username', 'email'].includes(field.key) &&
                    field.enabled &&
                    account[field.key],
            )
        )
            return true;
        return settings.providers.some(
            (provider) =>
                provider.available &&
                accounts.some(
                    (link) =>
                        link.provider === provider.key &&
                        link.app_key_hash === provider.config.appKeyHash,
                ),
        );
    }
    const blocked = users.filter(
        (account) => canLogin(account, current) && !canLogin(account, next),
    );
    if (blocked.some((account) => account.id === actorId))
        fail(
            409,
            '현재 관리자 계정의 마지막 로그인 수단입니다. 다른 계정을 연결하거나 비밀번호 로그인을 확인한 뒤 변경하세요.',
        );
    const admins = blocked.filter(
        (account) => account.status === 'active' && account.roleRecord.can_manage,
    );
    if (admins.length)
        fail(
            409,
            `활성 관리자 ${admins.length}명의 마지막 로그인 수단이 사라집니다. 다른 로그인 수단을 먼저 준비하세요.`,
        );
    if (blocked.length)
        fail(
            409,
            `회원 ${blocked.length}명의 마지막 로그인 수단이 사라집니다. 다른 계정을 연결하거나 비밀번호를 설정한 뒤 변경하세요.`,
        );
}

async function editFields(body, actorId) {
    const fields = validateFieldSettings(body);
    const providers = await sequelize.transaction(async (transaction) => {
        const options = { transaction, lock: transaction.LOCK.UPDATE };
        const currentFields = await listFields(options);
        const currentProviders = await listProviderOptions(options);
        const requested = validateProviderSettings(body, currentProviders);
        const fieldsChanged = fields.some(
            (field) =>
                currentFields.find((item) => item.key === field.key).enabled !== field.enabled,
        );
        const nextProviders = currentProviders.map((provider) => {
            const enabled = requested.find((item) => item.key === provider.key).enabled;
            return {
                ...provider,
                enabled,
                available: enabled && provider.configured,
                revision:
                    provider.revision + (fieldsChanged || provider.enabled !== enabled ? 1 : 0),
            };
        });
        if (
            !fields.find((field) => field.key === 'email').enabled &&
            !nextProviders.some((provider) => provider.available)
        )
            fail(
                409,
                '이메일을 끄려면 연결 설정을 완료한 카카오 또는 구글 로그인 하나를 켜 두세요.',
            );
        await checkRemainingLogin(
            { fields: currentFields, providers: currentProviders },
            { fields, providers: nextProviders },
            transaction,
            actorId,
        );
        await MemberField.bulkCreate(fields, {
            fields: ['key', 'enabled'],
            updateOnDuplicate: ['enabled'],
            transaction,
        });
        await MemberField.bulkCreate(
            nextProviders.map(({ key, enabled, revision }) => ({
                key: key + '_login',
                enabled,
                revision,
            })),
            { updateOnDuplicate: ['enabled', 'revision'], transaction },
        );
        if (!fields.find((field) => field.key === 'email').enabled) {
            // 껐다 켜도 이전 메일 인증이 부활하지 않는다. 회원 정보는 변경하지 않는다.
            await SignupCode.destroy({ where: {}, transaction });
            await PasswordReset.destroy({ where: { used_at: null }, transaction });
        }
        return publicProviders(nextProviders);
    });
    if (!fields.find((field) => field.key === 'email').enabled) cancelVerification();
    return {
        message: '가입·로그인 설정 저장 완료',
        fields,
        providers,
        canRequestResetEmail:
            fields.some((field) => field.key === 'email' && field.enabled) && canSendResetEmail(),
    };
}

module.exports = { readSettings, editFields };
