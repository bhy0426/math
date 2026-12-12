const { sequelize, MemberField, User } = require('../../models');
const { fail } = require('../../shared/helpers');
const { isMaster, lockManagementPolicy } = require('./management-policy.service');
const { checkRemainingLogin } = require('./member-settings.service');
const { findUser } = require('../user/account');
const { readLoginSettings } = require('../auth/login-options.service');
const { reserveLoginAttempt, finishLoginAttempt } = require('../auth/login-limit');
const { verifyPassword } = require('../auth/password');
const { ENV_NAMES } = require('../auth/social.config');
const { appOrigin, callbackFor, proposedKeys, writeSocialEnv } = require('../auth/social-env');
const { createKeyPair, openRequest } = require('../../../shared/key-envelope.mjs');

// 전송용 키는 서버 프로세스 안에서만 유지한다. OAuth 키와는 별개다.
const transport = createKeyPair();
const usedRequests = new Map();
const lifetime = 2 * 60 * 1000;

async function accessFor(userId) {
    if (!appOrigin() || !(await isMaster(userId))) return undefined;
    return {
        publicKey: (await transport).publicKey,
        callbacks: { kakao: callbackFor('kakao'), google: callbackFor('google') },
    };
}

async function readOnce(provider, action, body) {
    let message;
    try {
        message = await openRequest((await transport).privateKey, provider, action, body);
    } catch {
        fail(400, '암호화 요청을 확인할 수 없습니다. 새로고침 후 다시 시도하세요.');
    }
    const now = Date.now();
    const { time, payload } = message;
    if (
        !Number.isSafeInteger(time) ||
        Math.abs(now - time) > lifetime ||
        !payload ||
        typeof payload.password !== 'string'
    )
        fail(400, '비밀번호를 입력하고 기기 시간을 확인하세요.');
    for (const [id, expires] of usedRequests) if (expires < now) usedRequests.delete(id);
    if (usedRequests.has(body.data)) fail(409, '이미 처리된 요청입니다. 다시 확인하세요.');
    if (usedRequests.size >= 512) fail(429, '잠시 후 다시 시도하세요.');
    usedRequests.set(body.data, time + lifetime);
    return message;
}

async function confirmPassword(id, password) {
    const account = await User.findByPk(id, {
        attributes: ['password_hash', 'password_login_enabled'],
    });
    const attempt = await reserveLoginAttempt(id);
    if (
        !account ||
        account.password_login_enabled === false ||
        !password ||
        !(await verifyPassword(password, account.password_hash))
    )
        fail(403, '마스터 비밀번호를 다시 확인하세요.');
    await finishLoginAttempt(attempt, true);
    return account.password_hash;
}

async function requireCurrentMaster(actor, hash, transaction) {
    const policy = await lockManagementPolicy(transaction);
    if (policy.master_user_id !== actor.id) fail(403, '마스터만 사용할 수 있습니다.');
    const account = await findUser(actor.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (
        !account ||
        account.status !== 'active' ||
        !account.roleRecord.can_manage ||
        account.session_version !== actor.session_version ||
        account.password_login_enabled === false ||
        account.password_hash !== hash
    )
        fail(403, '계정 상태가 변경되었습니다. 다시 로그인하세요.');
}

async function useKeys(actor, provider, action, body) {
    if (!Object.hasOwn(ENV_NAMES, provider)) fail(404, '등록된 로그인 제공자가 아닙니다.');
    if (!(await isMaster(actor.id))) fail(403, '마스터만 사용할 수 있습니다.');
    const { payload, reply } = await readOnce(provider, action, body);
    const hash = await confirmPassword(actor.id, payload.password);
    let rollback;
    try {
        return await sequelize.transaction(async (transaction) => {
            const current = await readLoginSettings({ transaction, lock: transaction.LOCK.UPDATE });
            await requireCurrentMaster(actor, hash, transaction);
            const entry = current.providers.find((p) => p.key === provider);
            if (action === 'reveal') {
                if (!entry.configured) fail(404, '아직 등록한 키가 없습니다.');
                const { clientId, clientSecret } = entry.config;
                return reply({ clientId, clientSecret });
            }
            if (!Number.isSafeInteger(payload.revision) || payload.revision < 0)
                fail(400, '설정 버전을 확인하세요.');
            if (payload.revision !== entry.revision)
                fail(409, '로그인 설정이 바뀌었습니다. 새로고침 후 다시 시도하세요.');
            const { values, config } = proposedKeys(provider, payload);
            if (!config.configured) fail(400, '로그인 설정을 확인하세요.');
            if (config.appKeyHash !== entry.config.appKeyHash) {
                const next = current.providers.map((p) =>
                    p.key === provider
                        ? { ...p, config, configured: true, available: p.enabled }
                        : p,
                );
                await checkRemainingLogin(
                    current,
                    { ...current, providers: next },
                    transaction,
                    actor.id,
                );
            }
            const revision = entry.revision + 1;
            const [affected] = await MemberField.update(
                { revision },
                { where: { key: provider + '_login', revision: entry.revision }, transaction },
            );
            if (affected !== 1) fail(409, '로그인 설정이 바뀌었습니다. 다시 확인하세요.');
            rollback = writeSocialEnv(values);
            transaction.afterCommit(() => {
                Object.assign(process.env, values);
            });
            return { message: '로그인 키를 저장했습니다.', configured: true, revision };
        });
    } catch (error) {
        if (rollback) rollback();
        throw error;
    }
}

module.exports = { accessFor, useKeys };
