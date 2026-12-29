const { describe, it, before, beforeEach, after } = require('mocha');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { ConnectionError } = require('sequelize');
require('./database-env');
process.env.TEST_PASSWORD = crypto.randomBytes(24).toString('hex');
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
process.env.GOOGLE_CLIENT_ID = 'synthetic-google-client';
process.env.GOOGLE_CLIENT_SECRET = 'synthetic-google-secret';
process.env.KAKAO_REST_API_KEY = 'synthetic-kakao-client';
process.env.KAKAO_CLIENT_SECRET = 'synthetic-kakao-secret';
const { sequelize, User, SocialAccount, MemberField } = require('../src/models');
const { resetData } = require('./reset-data');
const { client, loginPath } = require('./http-client');
const { socialConfig } = require('../src/modules/auth/social.config');
const app = require('../src/app');
const nativeFetch = globalThis.fetch;
const codes = new Map();
let pauseTokenExchange;
let server,
    base,
    admin,
    studentId,
    viewerId,
    upstreamCalls = 0;

async function login(request, identifier, password = process.env.TEST_PASSWORD) {
    return request('POST', loginPath(identifier), { identifier, password });
}
async function begin(request, provider, mode = '') {
    const response = await request(
        'GET',
        `/auth/${provider}${mode && !mode.startsWith('?') ? '/' + mode : mode}`,
    );
    assert.equal(response.status, 303);
    return new URL(response.headers.get('location'));
}
async function authorize(request, provider, identity, mode = '') {
    const location = await begin(request, provider, mode);
    const code = crypto.randomUUID();
    codes.set(code, { identity, provider, challenge: location.searchParams.get('code_challenge') });
    return request(
        'GET',
        `/auth/${provider}/callback?code=${code}&state=${location.searchParams.get('state')}`,
    );
}
async function configure(enabled) {
    return admin('PATCH', '/manager/member-fields', {
        fields: ['username', 'nickname'].map((key) => ({
            key,
            enabled: enabled.includes(key),
        })),
    });
}

// 비밀번호로만 로그인하는 회원이 있으면 API가 저장을 막으므로, 꺼진 상태는 DB에서 직접 만든다.
async function turnOffUsername() {
    await MemberField.update({ enabled: false }, { where: { key: 'username' } });
}

describe('구글·카카오 복구와 회원 항목 설정', () => {
    before(async () => {
        await resetData();
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        base = `http://127.0.0.1:${server.address().port}`;
        process.env.GOOGLE_REDIRECT_URI = base + '/auth/google/callback';
        process.env.KAKAO_REDIRECT_URI = base + '/auth/kakao/callback';
        globalThis.fetch = async (url, options) => {
            if (
                [
                    'https://oauth2.googleapis.com/token',
                    'https://kauth.kakao.com/oauth/token',
                ].includes(url)
            ) {
                upstreamCalls++;
                const data = codes.get(options.body.get('code'));
                if (!data) return Response.json({ error: 'invalid_grant' }, { status: 400 });
                if (pauseTokenExchange) await pauseTokenExchange();
                if (data.provider === 'google') {
                    assert.equal(
                        options.body.get('client_secret'),
                        process.env.GOOGLE_CLIENT_SECRET,
                    );
                    assert.equal(
                        crypto
                            .createHash('sha256')
                            .update(options.body.get('code_verifier'))
                            .digest('base64url'),
                        data.challenge,
                    );
                }
                return Response.json({ access_token: options.body.get('code') });
            }
            if (
                [
                    'https://openidconnect.googleapis.com/v1/userinfo',
                    'https://kapi.kakao.com/v2/user/me',
                ].includes(url)
            ) {
                upstreamCalls++;
                const data = codes.get(options.headers.Authorization.slice('Bearer '.length));
                return Response.json(
                    data.provider === 'google'
                        ? { sub: data.identity, email: 'admin@mathsite.local' }
                        : { id: data.identity },
                );
            }
            return nativeFetch(url, options);
        };
        admin = client(() => base);
        assert.equal((await login(admin, 'admin')).status, 200);
        studentId = (await User.findOne({ where: { username: 'student' } })).id;
        viewerId = (await User.findOne({ where: { username: 'viewer' } })).id;
    });
    after(async () => {
        globalThis.fetch = nativeFetch;
        server?.closeAllConnections();
        if (server) await new Promise((resolve) => server.close(resolve));
        await sequelize.close();
    });

    it('구글 미설정·잘못된 복귀 주소 거절과 상태 응답 비밀값 비노출', async () => {
        const request = client(() => base);
        const secret = process.env.GOOGLE_CLIENT_SECRET;
        delete process.env.GOOGLE_CLIENT_SECRET;
        assert.equal((await request('GET', '/auth/google')).status, 503);
        assert.deepEqual((await request('GET', '/auth/google/status')).json, {
            enabled: true,
            configured: false,
            available: false,
            revision: 0,
            registrationRequired: false,
            linked: false,
        });
        process.env.GOOGLE_CLIENT_SECRET = secret;
        const uri = process.env.GOOGLE_REDIRECT_URI;
        process.env.GOOGLE_REDIRECT_URI = 'https://example.com/wrong';
        assert.equal((await request('GET', '/auth/google')).status, 503);
        process.env.GOOGLE_REDIRECT_URI = uri;
        assert.equal(
            JSON.stringify((await request('GET', '/auth/google/status')).json).includes(secret),
            false,
        );
    });

    it('구글 state·다른 브라우저·취소·코드 재사용 차단과 PKCE', async () => {
        const request = client(() => base);
        const location = await begin(request, 'google');
        assert.equal(location.origin, 'https://accounts.google.com');
        assert.equal(location.searchParams.get('scope'), 'openid');
        assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
        assert.equal(location.searchParams.has('client_secret'), false);
        const callback = `/auth/google/callback?code=unknown&state=${location.searchParams.get('state')}`;
        const before = upstreamCalls;
        assert.equal((await client(() => base)('GET', callback)).status, 400);
        assert.equal(
            (await request('GET', callback.replace(/state=.*/, 'state=' + 'a'.repeat(64)))).status,
            400,
        );
        assert.equal(upstreamCalls, before);
        const cancelled = await begin(request, 'google');
        assert.equal(
            (
                await request(
                    'GET',
                    `/auth/google/callback?error=access_denied&state=${cancelled.searchParams.get('state')}`,
                )
            ).headers.get('location'),
            '/login?google=cancelled',
        );
        assert.equal((await request('GET', callback)).status, 400);
    });

    it('구글 가입은 승인 대기이며 이메일 일치로 관리자 계정과 합치지 않음', async () => {
        assert.equal((await configure(['username', 'nickname'])).status, 200);
        const request = client(() => base);
        assert.equal(
            (await authorize(request, 'google', 'google-new')).headers.get('location'),
            '/register?google=register',
        );
        assert.equal((await request('GET', '/auth/status')).json.loggedIn, false);
        const extra = await request('POST', '/auth/google/register', {
            nickname: '구글 신규',
            email: 'admin@mathsite.local',
            password: 'unused-password',
            username: 'must_not_save',
            role: 'admin',
        });
        assert.equal(extra.status, 400);
        const response = await request('POST', '/auth/google/register', { nickname: '구글 신규' });
        assert.equal(response.status, 201);
        assert.equal(response.json.user.canManage, false);
        assert.equal(response.json.user.status, 'pending');
        const account = await User.findByPk(response.json.user.id);
        assert.equal(account.email, null);
        assert.equal(account.username, null);
        assert.equal('email' in response.json.user, false);
        assert.equal((await configure(['username', 'nickname'])).status, 200);
        assert.equal(
            (await authorize(request, 'google', 'google-new')).headers.get('location'),
            '/login?google=approval',
        );
        await admin('PATCH', `/manager/users/${response.json.user.id}/status`, {
            status: 'active',
        });
        assert.equal(
            (await authorize(request, 'google', 'google-new')).headers.get('location'),
            '/courses',
        );
        assert.equal((await request('GET', '/manager/users')).status, 403);
    });

    it('로그인한 계정에만 소셜 연결, 연결 충돌·권한 상승 차단', async () => {
        const request = client(() => base);
        assert.equal((await request('GET', '/auth/google/link')).status, 401);
        await login(request, 'student');
        assert.equal(
            (await authorize(request, 'google', 'google-student', 'link')).headers.get('location'),
            '/user',
        );
        assert.equal((await request('GET', '/auth/google/status')).json.linked, true);
        assert.equal(
            (await authorize(request, 'kakao', 700001, 'link')).headers.get('location'),
            '/user',
        );
        const attacker = client(() => base);
        await login(attacker, 'viewer');
        assert.equal((await authorize(attacker, 'google', 'google-student', 'link')).status, 409);
        assert.equal((await attacker('GET', '/user')).json.user.id, viewerId);
    });

    it('구글 인증으로 연결된 회원만 비밀번호 변경, 기존 세션·복구 재사용 무효화', async () => {
        const previous = client(() => base);
        await login(previous, 'student');
        const request = client(() => base);
        assert.equal(
            (await request('POST', '/auth/reset', { password: 'new-password-123' })).status,
            400,
        );
        assert.equal(
            (await authorize(request, 'google', 'google-student', 'recover')).headers.get(
                'location',
            ),
            '/reset?verified=google',
        );
        assert.equal((await request('GET', '/auth/reset/status')).json.verified, true);
        assert.equal((await request('GET', '/auth/status')).json.loggedIn, false);
        const unrelated = client(() => base);
        assert.equal(
            (
                await unrelated('POST', '/auth/reset', {
                    userId: studentId,
                    verified: true,
                    password: 'forged-password',
                })
            ).status,
            400,
        );
        assert.equal(
            (await request('POST', '/auth/reset', { password: 'new-password-123' })).status,
            200,
        );
        assert.equal((await previous('GET', '/user')).status, 401);
        assert.equal(
            (await request('POST', '/auth/reset', { password: 'another-password' })).status,
            400,
        );
        assert.equal(
            (
                await login(
                    client(() => base),
                    'student',
                )
            ).status,
            401,
        );
        assert.equal(
            (
                await login(
                    client(() => base),
                    'student',
                    'new-password-123',
                )
            ).status,
            200,
        );
    });

    it('복구 인증의 5분 만료와 동시 재설정 중 한 번만 성공', async () => {
        const request = client(() => base);
        await authorize(request, 'google', 'google-student', 'recover');
        const originalNow = Date.now;
        const future = originalNow() + 6 * 60 * 1000;
        try {
            Date.now = () => future;
            assert.equal((await request('GET', '/auth/reset/status')).json.verified, false);
            assert.equal(
                (await request('POST', '/auth/reset', { password: 'expired-password' })).status,
                400,
            );
        } finally {
            Date.now = originalNow;
        }
        await authorize(request, 'google', 'google-student', 'recover');
        const results = await Promise.all([
            request('POST', '/auth/reset', { password: 'concurrent-password' }),
            request('POST', '/auth/reset', { password: 'concurrent-password' }),
        ]);
        assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
    });

    it('카카오 재인증·미연결·승인 상태·세션 버전 변경 후 복구 차단', async () => {
        const request = client(() => base);
        const location = await begin(request, 'kakao', 'recover');
        assert.equal(location.searchParams.get('prompt'), 'login');
        assert.equal(
            (await authorize(request, 'kakao', 799999, 'recover')).headers.get('location'),
            '/reset?kakao=unlinked',
        );
        assert.equal((await request('GET', '/auth/reset/status')).json.verified, false);
        assert.equal(
            (await authorize(request, 'kakao', 700001, 'recover')).headers.get('location'),
            '/reset?verified=kakao',
        );
        await admin('PATCH', `/manager/users/${studentId}/status`, { status: 'suspended' });
        assert.equal((await request('GET', '/auth/reset/status')).json.verified, false);
        assert.equal(
            (await request('POST', '/auth/reset', { password: 'forged-password' })).status,
            400,
        );
        await admin('PATCH', `/manager/users/${studentId}/status`, { status: 'active' });
        assert.equal(
            (await authorize(request, 'kakao', 700001, 'recover')).headers.get('location'),
            '/reset?verified=kakao',
        );
        assert.equal(
            (await request('POST', '/auth/reset', { password: process.env.TEST_PASSWORD })).status,
            200,
        );
    });

    it('회원 항목 설정은 관리자만, 비정상 설정·모든 로그인 항목 끄기 거절', async () => {
        const guest = client(() => base);
        assert.equal((await guest('GET', '/auth/fields')).json.fields.length, 2);
        assert.equal((await guest('PATCH', '/manager/member-fields', {})).status, 401);
        const student = client(() => base);
        await login(student, 'student');
        assert.equal((await student('PATCH', '/manager/member-fields', {})).status, 403);
        assert.equal((await configure(['username'])).status, 400);
        assert.equal(
            (await admin('PATCH', '/manager/member-fields', { fields: [null, null] })).status,
            400,
        );
        assert.equal(
            (
                await admin('PATCH', '/manager/member-fields', {
                    fields: [{ key: 'role', enabled: true }],
                })
            ).status,
            400,
        );
    });

    it('회원 아이디를 꺼도 관리자 전용 아이디는 유지하고, 일반·관리자 로그인을 분리한다', async () => {
        const owner = await User.findOne({ where: { username: 'admin' } });
        const email = owner.email;
        try {
            await owner.update({ email: null });
            await turnOffUsername();
            const fresh = client(() => base);
            assert.equal((await login(fresh, 'admin')).status, 200);
            assert.equal(
                (
                    await login(
                        client(() => base),
                        'student',
                    )
                ).status,
                401,
            );
            assert.equal(
                (
                    await client(() => base)('POST', '/auth/login', {
                        identifier: 'admin',
                        password: process.env.TEST_PASSWORD,
                    })
                ).status,
                401,
            );
        } finally {
            await owner.update({ email });
            await configure(['username', 'nickname']);
        }
    });

    it('연결된 관리자는 두 로그인 화면에서 소셜 로그인하고, 일반 회원은 관리자 화면에서 거부한다', async () => {
        for (const provider of ['google', 'kakao']) {
            const identity = provider === 'google' ? 'admin-entry' : '9385711';
            const request = client(() => base);
            const existing = await User.findOne({ where: { username: 'admin' } });
            assert.equal(
                await SocialAccount.count({ where: { provider, user_id: existing.id } }),
                0,
            );
            try {
                assert.equal(
                    (await authorize(admin, provider, identity, 'link')).headers.get('location'),
                    '/user',
                );
                assert.equal(
                    (await authorize(request, provider, identity)).headers.get('location'),
                    '/manager',
                );
                assert.equal((await request('GET', '/auth/status')).json.user.canManage, true);
                await request('POST', '/auth/logout');
                // 검색 중에 로그인하면 관리자도 검색 결과로 돌아간다.
                assert.equal(
                    (await authorize(request, provider, identity, '?search=math')).headers.get(
                        'location',
                    ),
                    '/?q=math',
                );
                await request('POST', '/auth/logout');
                await existing.update({ status: 'suspended' });
                assert.equal(
                    (await authorize(request, provider, identity)).headers.get('location'),
                    '/login?' + provider + '=approval',
                );
                assert.equal((await request('GET', '/auth/status')).json.loggedIn, false);
                await existing.update({ status: 'active' });
                assert.equal(
                    (await authorize(request, provider, identity, 'admin')).headers.get('location'),
                    '/manager',
                );
                assert.equal((await request('GET', '/auth/status')).json.user.canManage, true);
            } finally {
                await existing.update({ status: 'active' });
                await SocialAccount.destroy({
                    where: { provider, user_id: existing.id, provider_user_id: identity },
                });
            }
            const student = client(() => base);
            const studentIdentity = provider === 'google' ? 'student-entry' : '9385712';
            const link = await SocialAccount.create({
                provider,
                app_key_hash: socialConfig(provider).appKeyHash,
                provider_user_id: studentIdentity,
                user_id: viewerId,
                user_scope: provider === 'google' ? '' : socialConfig(provider).appKeyHash,
            });
            try {
                assert.equal(
                    (await authorize(student, provider, studentIdentity, 'admin')).headers.get(
                        'location',
                    ),
                    '/admin/login?' + provider + '=denied',
                );
                assert.equal((await student('GET', '/auth/status')).json.loggedIn, false);
            } finally {
                await link.destroy();
            }
        }
        const unknown = client(() => base);
        assert.equal(
            (await authorize(unknown, 'google', 'unknown-admin', 'admin')).headers.get('location'),
            '/admin/login?google=denied',
        );
        assert.equal(
            (await unknown('GET', '/auth/google/status')).json.registrationRequired,
            false,
        );
    });

    it('기존 이메일 로그인 호환을 유지하면서 프로필에서는 이메일을 제외한다', async () => {
        const owner = await User.findOne({ where: { username: 'admin' } });
        await owner.update({ username: null });
        try {
            const legacy = client(() => base);
            assert.equal((await login(legacy, owner.email)).status, 200);
            assert.equal('email' in (await legacy('GET', '/user')).json.user, false);
            await turnOffUsername();
            assert.equal(
                (
                    await login(
                        client(() => base),
                        owner.email,
                    )
                ).status,
                200,
            );
            assert.equal((await User.findByPk(owner.id)).email, owner.email);
            await MemberField.create({ key: 'email', enabled: false });
            assert.equal(
                (
                    await login(
                        client(() => base),
                        owner.email,
                    )
                ).status,
                401,
            );
        } finally {
            await MemberField.destroy({ where: { key: 'email' } });
            await owner.update({ username: 'admin' });
            assert.equal((await configure(['username', 'nickname'])).status, 200);
        }
    });

    it('회원 아이디를 끄면 이메일 비밀번호 로그인과 입력창도 함께 꺼진다', async () => {
        const student = await User.findByPk(studentId);
        const guest = client(() => base);
        const loginByEmail = () =>
            guest('POST', '/auth/login', {
                identifier: student.email,
                password: process.env.TEST_PASSWORD,
            });
        assert.ok(student.email);
        try {
            assert.equal((await loginByEmail()).status, 200);
            await guest('POST', '/auth/logout');

            // 비밀번호로만 로그인하는 회원이 남아 있으면 끌 수 없다.
            const blocked = await configure(['nickname']);
            assert.equal(blocked.status, 409);
            assert.match(blocked.json.message, /마지막 로그인 수단/);

            await turnOffUsername();
            assert.equal((await guest('GET', '/auth/fields')).json.passwordLoginEnabled, false);
            assert.equal((await loginByEmail()).status, 401);
        } finally {
            assert.equal((await configure(['username', 'nickname'])).status, 200);
        }
        assert.equal((await guest('GET', '/auth/fields')).json.passwordLoginEnabled, true);
        assert.equal((await loginByEmail()).status, 200);
    });

    it('회원 항목 조회 중 DB 연결 한도 초과는 재시도 가능한 503으로 안내한다', async () => {
        const findAll = MemberField.findAll;
        MemberField.findAll = async () => {
            const error = new Error(
                "User 'private-test-account' has exceeded 'max_user_connections'",
            );
            error.code = 'ER_USER_LIMIT_REACHED';
            throw new ConnectionError(error);
        };
        try {
            const response = await client(() => base)('GET', '/auth/fields');
            assert.equal(response.status, 503);
            assert.ok(Number(response.headers.get('retry-after')) > 0);
            assert.match(response.json.message, /접속 한도/);
            assert.doesNotMatch(response.json.message, /private-test-account/);
        } finally {
            MemberField.findAll = findAll;
        }
    });

    describe('카카오·구글 사용 설정과 관련 인증 흐름', () => {
        const fieldKeys = ['username', 'nickname'];
        const providerKeys = ['kakao', 'google'];

        function settings(enabledFields = fieldKeys, enabledProviders = providerKeys) {
            return {
                fields: fieldKeys.map((key) => ({ key, enabled: enabledFields.includes(key) })),
                providers: providerKeys.map((key) => ({
                    key,
                    enabled: enabledProviders.includes(key),
                })),
            };
        }
        async function save(enabledFields = fieldKeys, enabledProviders = providerKeys) {
            return admin(
                'PATCH',
                '/manager/member-fields',
                settings(enabledFields, enabledProviders),
            );
        }
        function callbackFor(location, provider, identity) {
            const code = crypto.randomUUID();
            codes.set(code, {
                provider,
                identity,
                challenge: location.searchParams.get('code_challenge'),
            });
            return `/auth/${provider}/callback?code=${code}&state=${location.searchParams.get('state')}`;
        }

        beforeEach(async () => {
            await resetData();
            codes.clear();
            pauseTokenExchange = null;
            admin = client(() => base);
            assert.equal((await login(admin, 'admin')).status, 200);
            studentId = (await User.findOne({ where: { username: 'student' } })).id;
            viewerId = (await User.findOne({ where: { username: 'viewer' } })).id;
        });

        it('처음에는 두 제공자 사용을 유지하며 공개 설정에는 비밀값을 포함하지 않는다', async () => {
            const response = await client(() => base)('GET', '/auth/fields');
            assert.equal(response.status, 200);
            assert.equal(response.json.fields.length, 2);
            assert.deepEqual(
                response.json.providers.map(({ key }) => key),
                providerKeys,
            );
            for (const provider of response.json.providers) {
                assert.equal(provider.enabled, true);
                assert.equal(provider.configured, true);
                assert.equal(provider.available, true);
            }
            const encoded = JSON.stringify(response.json);
            for (const value of [process.env.GOOGLE_CLIENT_SECRET, process.env.KAKAO_CLIENT_SECRET])
                assert.equal(encoded.includes(value), false);
        });

        it('소셜 사용 변경은 관리자만 가능하고 잘못된 두 제공자 입력은 원자적으로 거절한다', async () => {
            const body = settings(fieldKeys, []);
            const guest = client(() => base);
            const student = client(() => base);
            await login(student, 'student');
            assert.equal((await guest('PATCH', '/manager/member-fields', body)).status, 401);
            assert.equal((await student('PATCH', '/manager/member-fields', body)).status, 403);
            const before = (await admin('GET', '/manager/member-fields')).json;
            for (const providers of [
                null,
                [],
                [{ key: 'kakao', enabled: true }],
                [
                    { key: 'kakao', enabled: true },
                    { key: 'kakao', enabled: false },
                ],
                [
                    { key: 'other', enabled: true },
                    { key: 'google', enabled: true },
                ],
                [
                    { key: 'kakao', enabled: 'false' },
                    { key: 'google', enabled: true },
                ],
            ]) {
                const response = await admin('PATCH', '/manager/member-fields', {
                    ...settings(),
                    providers,
                });
                assert.equal(response.status, 400);
                assert.deepEqual((await admin('GET', '/manager/member-fields')).json, before);
            }
        });

        it('가입에 사용할 마지막 공급자를 끄거나 이메일 항목을 다시 추가할 수 없다', async () => {
            const before = await User.findAll({ order: [['id', 'ASC']], raw: true });
            assert.equal((await save(fieldKeys, ['google'])).status, 200);
            assert.equal((await save(fieldKeys, [])).status, 409);
            assert.equal(
                (
                    await admin('PATCH', '/manager/member-fields', {
                        fields: [...settings().fields, { key: 'email', enabled: true }],
                    })
                ).status,
                400,
            );
            assert.deepEqual(await User.findAll({ order: [['id', 'ASC']], raw: true }), before);
        });

        it('꺼 둔 공급자의 로그인·연동·복구·콜백·가입을 차단하고 연동 자료를 보존한다', async () => {
            const student = client(() => base);
            await login(student, 'student');
            await authorize(student, 'google', 'toggle-student', 'link');
            const before = await SocialAccount.findAll({ raw: true });
            assert.equal((await save(fieldKeys, ['kakao'])).status, 200);
            const guest = client(() => base);
            const callsBefore = upstreamCalls;
            for (const suffix of ['', '/recover', '/callback?code=invalid&state=' + 'a'.repeat(64)])
                assert.equal((await guest('GET', '/auth/google' + suffix)).status, 404);
            assert.equal((await student('GET', '/auth/google/link')).status, 404);
            assert.equal(
                (await guest('POST', '/auth/google/register', { nickname: '차단 대상' })).status,
                404,
            );
            assert.equal(upstreamCalls, callsBefore);
            assert.deepEqual(await SocialAccount.findAll({ raw: true }), before);
            assert.equal((await student('GET', '/user')).status, 200);
            assert.equal((await save()).status, 200);
            assert.equal((await student('GET', '/auth/google/status')).json.linked, true);
        });

        it('키가 빠진 공급자로는 설정을 끝낸 마지막 공급자를 대체할 수 없다', async () => {
            const secret = process.env.GOOGLE_CLIENT_SECRET;
            delete process.env.GOOGLE_CLIENT_SECRET;
            try {
                const state = (await client(() => base)('GET', '/auth/google/status')).json;
                assert.equal(state.enabled, true);
                assert.equal(state.configured, false);
                assert.equal(state.available, false);
                assert.equal((await client(() => base)('GET', '/auth/google')).status, 503);
                assert.equal((await save(fieldKeys, ['google'])).status, 409);
            } finally {
                process.env.GOOGLE_CLIENT_SECRET = secret;
            }
        });

        it('인증을 시작한 뒤 OFF→ON해도 이전 OAuth 콜백은 되살아나지 않는다', async () => {
            for (const provider of providerKeys) {
                const request = client(() => base);
                const location = await begin(request, provider);
                const callback = callbackFor(
                    location,
                    provider,
                    provider === 'google' ? 'stale-google' : 810002,
                );
                const before = upstreamCalls;
                assert.equal(
                    (
                        await save(
                            fieldKeys,
                            providerKeys.filter((key) => key !== provider),
                        )
                    ).status,
                    200,
                );
                assert.equal((await request('GET', callback)).status, 404);
                assert.equal((await save()).status, 200);
                assert.equal((await request('GET', callback)).status, 400);
                assert.equal(upstreamCalls, before);
                assert.equal((await request('GET', '/auth/status')).json.loggedIn, false);
            }
        });

        it('OFF→ON 뒤 이전 소셜 가입 대기 증명을 폐기하며 새 인증은 가입할 수 있다', async () => {
            assert.equal((await save(['username', 'nickname'])).status, 200);
            const request = client(() => base);
            const before = await User.count();
            await authorize(request, 'google', 'pending-before-switch');
            assert.equal(
                (await request('GET', '/auth/google/status')).json.registrationRequired,
                true,
            );
            assert.equal((await save(['username', 'nickname'], ['kakao'])).status, 200);
            assert.equal(
                (await request('GET', '/auth/google/status')).json.registrationRequired,
                false,
            );
            assert.equal((await save(['username', 'nickname'])).status, 200);
            assert.equal(
                (await request('GET', '/auth/google/status')).json.registrationRequired,
                false,
            );
            assert.equal(
                (await request('POST', '/auth/google/register', { nickname: '이전 신청' })).status,
                400,
            );
            assert.equal(await User.count(), before);
            await authorize(request, 'google', 'pending-before-switch');
            assert.equal(
                (await request('POST', '/auth/google/register', { nickname: '새 신청' })).status,
                201,
            );
        });

        it('OFF→ON 뒤 이전 비밀번호 복구 증명을 폐기하고 비밀번호·세션을 보존한다', async () => {
            const student = client(() => base);
            await login(student, 'student');
            await authorize(student, 'google', 'recovery-toggle', 'link');
            const request = client(() => base);
            await authorize(request, 'google', 'recovery-toggle', 'recover');
            assert.equal((await request('GET', '/auth/reset/status')).json.verified, true);
            const before = (await User.findByPk(studentId)).get({ plain: true });
            assert.equal((await save(fieldKeys, ['kakao'])).status, 200);
            assert.equal((await request('GET', '/auth/reset/status')).json.verified, false);
            assert.equal(
                (await request('POST', '/auth/reset', { password: 'invalid-old-proof' })).status,
                400,
            );
            assert.equal((await save()).status, 200);
            assert.equal((await request('GET', '/auth/reset/status')).json.verified, false);
            assert.equal(
                (await request('POST', '/auth/reset', { password: 'invalid-old-proof' })).status,
                400,
            );
            const after = (await User.findByPk(studentId)).get({ plain: true });
            assert.equal(after.password_hash, before.password_hash);
            assert.equal(after.session_version, before.session_version);
            assert.equal((await student('GET', '/user')).status, 200);
        });

        it('소셜 가입자의 임의 해시를 비밀번호로 간주하지 않고 유일한 로그인 수단을 보호한다', async () => {
            assert.equal((await save(['username', 'nickname'])).status, 200);
            const request = client(() => base);
            await authorize(request, 'google', 'social-only-lockout');
            const created = await request('POST', '/auth/google/register', {
                nickname: '소셜만 쓰는 학생',
            });
            assert.equal(created.status, 201);
            const accountId = created.json.user.id;
            assert.equal((await User.findByPk(accountId)).password_login_enabled, false);
            assert.equal((await save(['username', 'nickname'], ['kakao'])).status, 409);
            assert.equal(
                (await admin('PATCH', `/manager/users/${accountId}/status`, { status: 'active' }))
                    .status,
                200,
            );
            assert.equal((await save(['username', 'nickname'], ['kakao'])).status, 409);
            assert.equal((await authorize(request, 'google', 'social-only-lockout')).status, 303);
            assert.equal((await authorize(request, 'kakao', 810003, 'link')).status, 303);
            assert.equal((await save(['username', 'nickname'], ['kakao'])).status, 200);
            await request('POST', '/auth/logout');
            assert.equal((await authorize(request, 'kakao', 810003)).status, 303);
            assert.equal((await request('GET', '/user')).json.user.id, accountId);
        });

        it('유일한 로그인 수단이 꺼진 정지 회원은 수단을 복구한 뒤 정지를 해제한다', async () => {
            const request = client(() => base);
            await authorize(request, 'google', 'suspended-google-only');
            const created = await request('POST', '/auth/google/register', {
                nickname: '로그인 수단 복구 학생',
            });
            assert.equal(created.status, 201);
            const accountId = created.json.user.id;
            const path = `/manager/users/${accountId}/status`;
            assert.equal((await admin('PATCH', path, { status: 'active' })).status, 200);
            assert.equal((await admin('PATCH', path, { status: 'suspended' })).status, 200);
            const suspended = await User.findByPk(accountId);

            assert.equal((await save(fieldKeys, ['kakao'])).status, 200);
            const rejected = await admin('PATCH', path, { status: 'active' });
            assert.equal(rejected.status, 409);
            assert.match(rejected.json.message, /로그인 수단/);
            const after = await User.findByPk(accountId);
            assert.equal(after.status, 'suspended');
            assert.equal(after.session_version, suspended.session_version);

            assert.equal((await save()).status, 200);
            const restored = await admin('PATCH', path, { status: 'active' });
            assert.equal(restored.status, 200);
            assert.equal(restored.json.user.status, 'active');
            assert.equal((await authorize(request, 'google', 'suspended-google-only')).status, 303);
            assert.equal((await request('GET', '/user')).json.user.id, accountId);
        });

        it('이전 비밀번호로 로그인할 수 있는 소셜 연결 회원의 정지 해제를 허용한다', async () => {
            const student = client(() => base);
            await login(student, 'student');
            await authorize(student, 'google', 'suspended-legacy-password', 'link');
            await User.update({ password_login_enabled: null }, { where: { id: studentId } });
            const path = `/manager/users/${studentId}/status`;

            assert.equal((await admin('PATCH', path, { status: 'suspended' })).status, 200);
            assert.equal((await save(fieldKeys, ['kakao'])).status, 200);
            assert.equal((await admin('PATCH', path, { status: 'active' })).status, 200);
            assert.equal(
                (
                    await login(
                        client(() => base),
                        'student',
                    )
                ).status,
                200,
            );
        });

        it('다른 관리자가 있어도 설정을 바꾼 관리자의 유일한 로그인 수단은 끌 수 없다', async () => {
            const owner = await User.findOne({ where: { username: 'admin' } });
            await authorize(admin, 'google', 'owner-only-google', 'link');
            await owner.update({ password_login_enabled: false });
            await User.create({
                username: 'another_admin',
                nickname: '다른 관리자',
                email: 'another-admin@example.test',
                password_hash: owner.password_hash,
                password_login_enabled: true,
                role_id: owner.role_id,
                status: 'active',
            });
            const before = (await admin('GET', '/manager/member-fields')).json;
            assert.equal((await save(fieldKeys, ['kakao'])).status, 409);
            assert.deepEqual((await admin('GET', '/manager/member-fields')).json, before);
        });

        it('제공자 응답을 기다리는 사이 OFF하면 콜백이 회원 생성·로그인을 완료하지 않는다', async () => {
            const request = client(() => base);
            const location = await begin(request, 'google');
            const callback = callbackFor(location, 'google', 'network-race');
            let arrived;
            let release;
            const entered = new Promise((resolve) => {
                arrived = resolve;
            });
            const waiting = new Promise((resolve) => {
                release = resolve;
            });
            pauseTokenExchange = () => {
                arrived();
                return waiting;
            };
            const count = await User.count();
            const pending = request('GET', callback);
            try {
                await entered;
                assert.equal((await save(fieldKeys, ['kakao'])).status, 200);
            } finally {
                pauseTokenExchange = null;
                release();
            }
            assert.ok([400, 404].includes((await pending).status));
            assert.equal((await request('GET', '/auth/status')).json.loggedIn, false);
            assert.equal(await User.count(), count);
        });

        it('예전 화면의 회원 항목만 저장하는 요청은 소셜 설정을 다시 켜지 않는다', async () => {
            assert.equal((await save(fieldKeys, ['kakao'])).status, 200);
            assert.equal((await configure(['username', 'nickname'])).status, 200);
            const result = (await admin('GET', '/manager/member-fields')).json;
            assert.equal(result.providers.find(({ key }) => key === 'kakao').enabled, true);
            assert.equal(result.providers.find(({ key }) => key === 'google').enabled, false);
        });

        it('변경 없는 저장은 가입 인증을 유지하고 최종 제출에서 닉네임 중복을 다시 확인한다', async () => {
            const request = client(() => base);
            await authorize(request, 'google', 'nickname-collision');
            const nickname = '최종 제출 전에 쓰인 닉네임';
            assert.equal(
                (
                    await request('POST', '/auth/register/check', {
                        field: 'nickname',
                        value: nickname,
                    })
                ).status,
                200,
            );
            assert.equal((await save()).status, 200);
            assert.equal(
                (await request('GET', '/auth/google/status')).json.registrationRequired,
                true,
            );
            await User.update({ nickname }, { where: { id: viewerId } });
            assert.equal(
                (await request('POST', '/auth/google/register', { nickname })).status,
                409,
            );
            assert.equal(
                (await request('POST', '/auth/google/register', { nickname: '다른 닉네임' }))
                    .status,
                201,
            );
        });

        it('기존 소셜 회원은 비밀번호 로그인 성공을 확인한 뒤 유일 소셜 수단을 끌 수 있다', async () => {
            const student = client(() => base);
            await login(student, 'student');
            await authorize(student, 'google', 'legacy-local-password', 'link');
            await User.update({ password_login_enabled: null }, { where: { id: studentId } });
            assert.equal((await save(fieldKeys, ['kakao'])).status, 409);
            assert.equal(
                (
                    await login(
                        client(() => base),
                        'student',
                    )
                ).status,
                200,
            );
            assert.equal((await User.findByPk(studentId)).password_login_enabled, true);
            assert.equal((await save(fieldKeys, ['kakao'])).status, 200);
        });
    });
});
