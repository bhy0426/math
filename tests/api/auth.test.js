// 로그인·회원가입 확인 API: /api/auth/*
const assert = require('node:assert/strict');
const { describe, it, before } = require('mocha');
const { client, login, freshData } = require('./context');

describe('Auth API (/api/auth)', () => {
    before(freshData);

    it('GET /auth/status — 로그인 전에는 loggedIn=false, 로그인 후에는 회원 정보', async () => {
        const guest = client();
        assert.deepEqual((await guest('GET', '/auth/status')).json, {
            loggedIn: false,
            user: null,
        });
        const student = await login('student');
        const status = (await student('GET', '/auth/status')).json;
        assert.equal(status.loggedIn, true);
        assert.equal(status.user.role, 'student');
        assert.equal(status.user.nickname, '시청 허용 학생');
    });

    it('GET /auth/fields — 가입·로그인 화면에 필요한 공개 설정만 돌려준다', async () => {
        const response = await client()('GET', '/auth/fields');
        assert.equal(response.status, 200);
        assert.deepEqual(response.json.fields.map((field) => field.key).sort(), [
            'nickname',
            'username',
        ]);
        assert.equal(response.json.passwordLoginEnabled, true);
        assert.ok(Array.isArray(response.json.providers));
        assert.ok(!JSON.stringify(response.json).includes('secret'));
    });

    it('POST /auth/register/check — 닉네임 중복 확인', async () => {
        const guest = client();
        const check = (field, value) => guest('POST', '/auth/register/check', { field, value });
        const free = await check('nickname', '새 회원');
        assert.equal(free.status, 200);
        assert.equal(free.json.available, true);
        assert.equal((await check('nickname', '시청 허용 학생')).status, 409);
        assert.equal((await check('nickname', ' ')).status, 400);
        assert.equal((await check('email', 'student@mathsite.local')).status, 404);
    });

    it('POST /auth/login — 아이디·이메일 로그인 성공, 틀린 비밀번호는 401', async () => {
        const byUsername = client();
        const ok = await byUsername('POST', '/auth/login', {
            identifier: 'student',
            password: process.env.TEST_PASSWORD,
        });
        assert.equal(ok.status, 200);
        assert.equal(ok.json.user.role, 'student');

        const byEmail = client();
        const email = await byEmail('POST', '/auth/admin/login', {
            email: 'admin@mathsite.local',
            password: process.env.TEST_PASSWORD,
        });
        assert.equal(email.status, 200);
        assert.equal(email.json.user.canManage, true);

        for (const body of [
            { identifier: 'student', password: 'wrong-password' },
            { identifier: 'nobody', password: process.env.TEST_PASSWORD },
            { identifier: '', password: '' },
        ])
            assert.equal((await client()('POST', '/auth/login', body)).status, 401);
    });

    it('POST /auth/admin/login — 서버가 로그인 화면별 역할을 검사하고 거부 시 세션을 만들지 않는다', async () => {
        const password = process.env.TEST_PASSWORD;
        for (const [path, identifier] of [
            ['/auth/login', 'admin'],
            ['/auth/login', 'admin@mathsite.local'],
            ['/auth/admin/login', 'student'],
        ]) {
            const guest = client();
            const res = await guest('POST', path, { identifier, password, admin: true });
            assert.equal(res.status, 401);
            assert.equal((await guest('GET', '/auth/status')).json.loggedIn, false);
        }
        const admin = client();
        assert.equal(
            (await admin('POST', '/auth/admin/login', { identifier: 'admin', password })).status,
            200,
        );
        assert.equal((await admin('GET', '/manager')).status, 200);
    });

    it('POST /auth/logout — 로그아웃하면 같은 세션으로 회원 API를 쓸 수 없다', async () => {
        const student = await login('student');
        assert.equal((await student('GET', '/user')).status, 200);
        const response = await student('POST', '/auth/logout');
        assert.equal(response.status, 200);
        assert.equal((await student('GET', '/user')).status, 401);
        assert.equal((await student('GET', '/auth/status')).json.loggedIn, false);
    });

    it('GET /auth/reset/status — 소셜 본인 인증 전에는 verified=false', async () => {
        const response = await client()('GET', '/auth/reset/status');
        assert.equal(response.status, 200);
        assert.deepEqual(response.json, { verified: false, provider: null, revision: null });
    });

    it('POST /auth/reset — 본인 인증 없이 비밀번호를 바꿀 수 없다', async () => {
        // 인증 후 재설정 성공 흐름은 social.test.js에서 검사한다.
        const guest = client();
        assert.equal(
            (await guest('POST', '/auth/reset', { password: 'new-password-1' })).status,
            400,
        );
        assert.equal((await guest('POST', '/auth/reset', { token: 'old' })).status, 404);
    });

    it('등록되지 않은 API 주소는 JSON 404', async () => {
        const response = await client()('GET', '/does-not-exist');
        assert.equal(response.status, 404);
        assert.equal(typeof response.json.message, 'string');
    });
});
