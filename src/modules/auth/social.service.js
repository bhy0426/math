const crypto = require('node:crypto');
const { fail, parseRequiredText } = require('../../shared/helpers');
const { sequelize, Role, User } = require('../../models');
const { hashPassword } = require('./password');
const { findUser, publicUser } = require('../user/account');
const { saveSession, regenerateSession, loginSession } = require('./session');
const { listFields, validateFields } = require('../user/member-fields.service');
const {
    listProviderOptions,
    requireProvider,
    requireProviderProof,
    proofMatches,
} = require('./login-options.service');

const { adminLoginPage } = require('../../../shared/login-paths.mjs');

const loginPage = (flow) => (flow.admin ? adminLoginPage : '/login');

// 공급자별 통신·저장소를 받아 공통 인증 흐름을 만든다.
function createSocialService(name, getConfig, client, accounts) {
    const flowKey = `${name}Flow`;
    const registrationKey = `${name}Registration`;
    function validPending(req, provider) {
        const pending = req.session[registrationKey];
        return proofMatches(provider, pending) ? pending : null;
    }
    async function status(req) {
        const provider = (await listProviderOptions()).find(({ key }) => key === name);
        const { enabled, configured, available, revision, config } = provider;
        return {
            enabled,
            configured,
            available,
            revision,
            registrationRequired: Boolean(available && validPending(req, provider)),
            linked: Boolean(
                available &&
                req.user &&
                (await accounts.hasConnection(config.appKeyHash, req.user.id)),
            ),
        };
    }
    async function start(req) {
        const provider = await requireProvider(name);
        const config = getConfig();
        const mode = req.path === '/link' ? 'link' : req.path === '/recover' ? 'recover' : 'login';
        const admin = req.path === '/admin';
        // 복귀할 URL은 받지 않는다. 로그인에 성공하면 검색어로 내부 경로만 만든다.
        const search =
            mode === 'login' && !admin && typeof req.query?.search === 'string'
                ? req.query.search.trim().slice(0, 160)
                : '';
        if (mode === 'link' && !req.user) fail(401, '로그인이 필요합니다.');
        if (mode === 'login' && req.user)
            fail(409, '이미 로그인되어 있습니다. 계정 연결 버튼을 사용하세요.');
        const callback = new URL(config.redirectUri);
        if (req.get('host') !== callback.host || req.protocol !== callback.protocol.slice(0, -1)) {
            if (mode === 'link') fail(400, `${callback.origin}/에서 다시 로그인한 뒤 연결하세요.`);
            const startPath = mode === 'recover' ? '/recover' : admin ? '/admin' : '';
            const query = search ? '?' + new URLSearchParams({ search }) : '';
            return `${callback.origin}/auth/${name}${startPath}${query}`;
        }
        delete req.session[registrationKey];
        delete req.session.passwordRecovery;
        const flow = {
            state: crypto.randomBytes(32).toString('hex'),
            verifier: crypto.randomBytes(32).toString('base64url'),
            expiresAt: Date.now() + 10 * 60 * 1000,
            appKeyHash: config.appKeyHash,
            revision: provider.revision,
            mode,
            admin,
            search,
            userId: mode === 'link' ? req.user.id : null,
        };
        req.session[flowKey] = flow;
        await saveSession(req);
        return client.authorizationUrl(config, flow.state, flow);
    }
    async function callback(req) {
        const provider = await requireProvider(name);
        const flow = req.session[flowKey];
        const state = req.query.state;
        delete req.session[flowKey];
        await saveSession(req);
        if (
            !proofMatches(provider, flow) ||
            typeof state !== 'string' ||
            !/^[a-f0-9]{64}$/.test(state) ||
            !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(flow.state))
        )
            fail(400, '소셜 인증 요청이 만료되었거나 일치하지 않습니다. 다시 시작하세요.');
        const returnPage = flow.mode === 'recover' ? '/reset' : loginPage(flow);
        if (req.query.error) return `${returnPage}?${name}=cancelled`;
        if (flow.userId && req.user?.id !== flow.userId)
            fail(401, '연결을 시작한 계정으로 다시 로그인하세요.');
        // 외부 인증 중에는 DB를 잠그지 않는다. 응답 뒤 정책을 다시 잠그고 검사한다.
        const identity = await client.exchangeCode(
            provider.config,
            parseRequiredText(req.query.code, '인가 코드', 2048),
            flow,
        );
        const result = await resolveAccount(flow, identity, req.session.version);
        if (result.login)
            await loginSession(
                req,
                result.login.id,
                result.login.session_version,
                flow.mode === 'link' ? req.user.canManage : result.canManage,
            );
        else if (result.recovery || 'registration' in result) {
            await regenerateSession(req);
            if (result.recovery) req.session.passwordRecovery = result.recovery;
            if (result.registration) req.session[registrationKey] = result.registration;
            await saveSession(req);
        }
        return result.redirect;
    }
    async function resolveAccount(flow, identity, sessionVersion) {
        return sequelize.transaction(async (transaction) => {
            const options = { transaction, lock: transaction.LOCK.UPDATE };
            await listFields(options);
            const current = await requireProviderProof(name, flow, options);
            if (flow.mode === 'link') {
                const account = await findUser(flow.userId, options);
                if (
                    !account ||
                    account.status !== 'active' ||
                    account.session_version !== sessionVersion
                )
                    fail(401, '연결을 시작한 계정으로 다시 로그인하세요.');
                await accounts.linkAccount(current.config.appKeyHash, identity, flow.userId, {
                    transaction,
                });
                return { login: account, redirect: '/user' };
            }
            const account = await accounts.findAccount(
                current.config.appKeyHash,
                identity,
                options,
            );
            if (flow.mode === 'recover') {
                if (!account || account.status !== 'active')
                    return { redirect: `/reset?${name}=unlinked` };
                return {
                    recovery: {
                        userId: account.id,
                        version: account.session_version,
                        provider: name,
                        revision: current.revision,
                        appKeyHash: current.config.appKeyHash,
                        expiresAt: Date.now() + 5 * 60 * 1000,
                    },
                    redirect: `/reset?verified=${name}`,
                };
            }
            if (account) {
                const role = await Role.findByPk(account.role_id, { transaction });
                const canManage = Boolean(role.can_manage);
                // 관리자는 두 로그인 화면을 모두 쓸 수 있고, 일반 회원은 관리자 화면을 쓸 수 없다.
                if (flow.admin && !canManage)
                    return { redirect: loginPage(flow) + '?' + name + '=denied' };
                if (account.status !== 'active')
                    return { redirect: loginPage(flow) + '?' + name + '=approval' };
                let redirect = canManage ? '/manager' : '/courses';
                if (flow.search) redirect = '/?' + new URLSearchParams({ q: flow.search });
                return { login: account, canManage, redirect };
            }
            if (flow.admin) return { redirect: loginPage(flow) + '?' + name + '=denied' };
            return {
                registration: {
                    appKeyHash: current.config.appKeyHash,
                    revision: current.revision,
                    identity,
                    expiresAt: Date.now() + 10 * 60 * 1000,
                },
                redirect: `/register?${name}=register`,
            };
        });
    }
    async function register(req, body) {
        const accountId = await sequelize.transaction(async (transaction) => {
            const options = { transaction, lock: transaction.LOCK.UPDATE };
            const fields = await listFields(options);
            const provider = await requireProvider(name, options);
            const pending = validPending(req, provider);
            if (!pending || req.user) fail(400, '소셜 인증 후 10분 안에 가입 정보를 입력하세요.');
            if (Object.keys(body).length !== 1 || !Object.hasOwn(body, 'nickname'))
                fail(400, '닉네임만 입력해 주세요.');
            const values = await validateFields(body, {
                fields: fields.filter((field) => field.key === 'nickname'),
                transaction,
            });
            const role = await Role.findOne({ where: { code: 'student' }, transaction });
            const account = await User.create(
                {
                    ...values,
                    password_hash: await hashPassword(crypto.randomBytes(48).toString('hex')),
                    password_login_enabled: false,
                    role_id: role.id,
                    status: 'pending',
                },
                { transaction },
            );
            await accounts.createLink(pending.appKeyHash, pending.identity, account.id, {
                transaction,
            });
            return account.id;
        });
        await regenerateSession(req);
        return {
            message: '가입 완료. 관리자 승인 후 로그인하세요.',
            user: await publicUser(await findUser(accountId)),
        };
    }
    return { validPending, status, start, callback, register };
}

module.exports = { createSocialService };
