const { sequelize, User } = require('../../models');
const { fail } = require('../../shared/helpers');
const { findUser } = require('../user/account');
const { hashPassword, verifyPassword, needsRehash } = require('./password');
const { loginSession, regenerateSession } = require('./session');
const { reserveLoginAttempt, finishLoginAttempt } = require('./login-limit');
const { listFields, legacyEmailLoginEnabled } = require('../user/member-fields.service');
const {
    listProviderOptions,
    readLoginSettings,
    publicProviders,
    requireProviderProof,
    proofMatches,
} = require('./login-options.service');

const invalidLogin = '로그인 정보가 일치하지 않습니다.';

function status(user) {
    return { loggedIn: Boolean(user), user: user || null };
}

async function publicConfiguration() {
    return sequelize.transaction(async (transaction) => {
        const settings = await readLoginSettings({ transaction });
        const fields = settings.fields.filter((field) => field.enabled);
        return {
            fields,
            providers: publicProviders(settings.providers),
            // 일반 회원 화면의 비밀번호 입력창은 아이디 스위치를 따른다.
            passwordLoginEnabled: fields.some((field) => field.key === 'username'),
        };
    });
}

async function passwordIdentifierEnabled(key, admin, options) {
    // 아이디 스위치를 끄면 일반 회원은 이메일로도 비밀번호 로그인을 할 수 없다.
    // 관리자 전용 로그인은 이 스위치를 따르지 않는다.
    if (!admin) {
        const fields = await listFields(options);
        if (!fields.some((field) => field.key === 'username' && field.enabled)) return false;
    }
    return key === 'username' || legacyEmailLoginEnabled(options);
}

async function login(req, body, admin = false) {
    const value = body.identifier ?? body.email;
    const identifier = typeof value === 'string' ? value.trim().toLowerCase() : '';
    const key = identifier.includes('@') ? 'email' : 'username';
    if (!identifier || identifier.length > (key === 'email' ? 254 : 40)) fail(401, invalidLogin);
    if (!(await passwordIdentifierEnabled(key, admin))) fail(401, invalidLogin);
    const account = await User.findOne({
        where: { [key]: identifier },
    });
    const attempt = await reserveLoginAttempt(account?.id, identifier);
    const finish = (succeeded) =>
        finishLoginAttempt(attempt, succeeded).catch((error) =>
            console.error('로그인 시도 정리 실패:', error.name),
        );
    try {
        const result = await authenticate(req, account, {
            key,
            identifier,
            password: body.password,
            admin,
        });
        await finish(true);
        return result;
    } catch (error) {
        if (!error.status || error.status >= 500) await finish(false);
        throw error;
    }
}

async function authenticate(req, account, { key, identifier, password, admin }) {
    if (
        !account ||
        account.password_login_enabled === false ||
        !(await verifyPassword(password, account.password_hash))
    )
        fail(401, invalidLogin);
    if (account.status !== 'active') fail(403, '관리자 승인이 필요하거나 정지된 계정입니다.');
    const passwordHash = needsRehash(account.password_hash)
        ? await hashPassword(password, { legacyUpgrade: true })
        : account.password_hash;
    await sequelize.transaction(async (transaction) => {
        const options = { transaction, lock: transaction.LOCK.UPDATE };
        if (!(await passwordIdentifierEnabled(key, admin, options))) fail(401, invalidLogin);
        const current = await findUser(account.id, options);
        if (
            !current ||
            current.password_hash !== account.password_hash ||
            current.session_version !== account.session_version ||
            current[key] !== identifier
        )
            fail(401, '계정 정보가 변경되었습니다. 다시 로그인하세요.');
        if (Boolean(current.roleRecord.can_manage) !== admin) fail(401, invalidLogin);
        if (current.status !== 'active') fail(403, '관리자 승인이 필요하거나 정지된 계정입니다.');
        await current.update(
            { password_hash: passwordHash, password_login_enabled: true },
            { transaction },
        );
    });
    return {
        message: '로그인 완료',
        user: await loginSession(req, account.id, account.session_version, admin),
    };
}

async function logout(req) {
    await new Promise((resolve, reject) =>
        req.session.destroy((error) => (error ? reject(error) : resolve())),
    );
    return { message: '로그아웃 완료' };
}

async function recoveryStatus(req) {
    const recovery = req.session.passwordRecovery;
    const provider =
        recovery && (await listProviderOptions()).find((item) => item.key === recovery.provider);
    const account = proofMatches(provider, recovery) ? await User.findByPk(recovery.userId) : null;
    const verified = Boolean(
        account && account.status === 'active' && account.session_version === recovery.version,
    );
    return {
        verified,
        provider: verified ? recovery.provider : null,
        revision: verified ? recovery.revision : null,
    };
}

async function reset(body, req) {
    if (Object.hasOwn(body, 'token')) fail(404, '등록되지 않은 API입니다.');
    const recovery = req.session.passwordRecovery;
    if (!(await recoveryStatus(req)).verified) fail(400, '카카오·구글 본인 인증이 필요합니다.');
    const passwordHash = await hashPassword(body.password);
    await sequelize.transaction(async (transaction) => {
        const options = { transaction, lock: transaction.LOCK.UPDATE };
        await listFields(options);
        await requireProviderProof(recovery.provider, recovery, options);
        const account = await User.findByPk(recovery.userId, options);
        if (
            !account ||
            account.status !== 'active' ||
            account.session_version !== recovery.version ||
            recovery.expiresAt <= Date.now()
        )
            fail(400, '본인 인증이 만료되었습니다. 다시 인증하세요.');
        await account.update(
            {
                password_hash: passwordHash,
                password_login_enabled: true,
                session_version: account.session_version + 1,
            },
            { transaction },
        );
    });
    await regenerateSession(req);
    return { message: '비밀번호 변경 완료. 다시 로그인하세요.' };
}

async function currentAccount(req) {
    if (!req.session.userId) return null;
    const user = await findUser(req.session.userId, {
        attributes: ['id', 'nickname', 'username', 'role_id', 'status', 'session_version'],
    });
    return user && user.status === 'active' && user.session_version === req.session.version
        ? user
        : null;
}

module.exports = {
    status,
    publicConfiguration,
    login,
    logout,
    recoveryStatus,
    reset,
    currentAccount,
};
