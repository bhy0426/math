// 카카오·구글 로그인 API: /auth/kakao/*, /auth/google/* 와 비밀번호 재설정 성공 흐름
// 실제 카카오·구글 서버 대신 fetch를 가짜 응답으로 바꿔 검사한다.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { describe, it, before, after } = require('mocha');
const { base, client, login, freshData } = require('./context');

const nativeFetch = globalThis.fetch;
const codes = new Map();

// 소셜 로그인 시작 → 공급자 주소로 이동(303)
async function begin(request, provider, mode = '', search = '') {
    const suffix = search ? '?' + new URLSearchParams({ search }) : '';
    const response = await request('GET', `/auth/${provider}${mode ? '/' + mode : ''}${suffix}`);
    assert.equal(response.status, 303, response.json?.message);
    const location = new URL(response.headers.get('location'));
    assert.equal(location.searchParams.has('search'), false);
    return location;
}

// 공급자에서 인증을 마치고 우리 서버 callback으로 돌아온 상황을 만든다.
async function authorize(request, provider, identity, mode = '', search = '') {
    const location = await begin(request, provider, mode, search);
    const code = crypto.randomUUID();
    codes.set(code, { identity, provider });
    return request(
        'GET',
        `/auth/${provider}/callback?code=${code}&state=${location.searchParams.get('state')}`,
    );
}

describe('Social API (/auth/kakao, /auth/google)', () => {
    before(async () => {
        await freshData();
        process.env.GOOGLE_REDIRECT_URI = base() + '/auth/google/callback';
        process.env.KAKAO_REDIRECT_URI = base() + '/auth/kakao/callback';
        globalThis.fetch = async (url, options) => {
            if (
                [
                    'https://oauth2.googleapis.com/token',
                    'https://kauth.kakao.com/oauth/token',
                ].includes(url)
            ) {
                const data = codes.get(options.body.get('code'));
                if (!data) return Response.json({ error: 'invalid_grant' }, { status: 400 });
                return Response.json({ access_token: options.body.get('code') });
            }
            if (
                [
                    'https://openidconnect.googleapis.com/v1/userinfo',
                    'https://kapi.kakao.com/v2/user/me',
                ].includes(url)
            ) {
                const data = codes.get(options.headers.Authorization.slice('Bearer '.length));
                return Response.json(
                    data.provider === 'google' ? { sub: data.identity } : { id: data.identity },
                );
            }
            return nativeFetch(url, options);
        };
    });

    after(() => {
        globalThis.fetch = nativeFetch;
    });

    for (const provider of ['kakao', 'google']) {
        it(`GET /auth/${provider}/status — 설정 상태를 돌려주고 비밀값은 숨긴다`, async () => {
            const response = await client()('GET', `/auth/${provider}/status`);
            assert.equal(response.status, 200);
            assert.equal(response.json.available, true);
            assert.equal(response.json.linked, false);
            assert.ok(!JSON.stringify(response.json).includes('secret'));
        });

        it(`GET /auth/${provider} — ${provider} 인증 화면으로 이동(303)`, async () => {
            const location = await begin(client(), provider);
            assert.equal(
                location.origin,
                provider === 'google' ? 'https://accounts.google.com' : 'https://kauth.kakao.com',
            );
            assert.match(location.searchParams.get('state'), /^[0-9a-f]{64}$/);
        });
    }

    it('GET /auth/google/callback — 잘못된 state는 400, 취소하면 로그인 화면으로', async () => {
        const request = client();
        const bad = await request('GET', '/auth/google/callback?code=x&state=' + 'a'.repeat(64));
        assert.equal(bad.status, 400);
        const started = await begin(request, 'google');
        const cancelled = await request(
            'GET',
            `/auth/google/callback?error=access_denied&state=${started.searchParams.get('state')}`,
        );
        assert.equal(cancelled.headers.get('location'), '/login?google=cancelled');
    });

    it('POST /auth/google/register — 처음 온 소셜 회원은 닉네임만 받아 승인 대기로 가입', async () => {
        const request = client();
        assert.equal(
            (await request('POST', '/auth/google/register', { nickname: '바로 가입' })).status,
            400,
        );
        const callback = await authorize(request, 'google', 'google-new-user');
        assert.equal(callback.headers.get('location'), '/register?google=register');
        const extra = await request('POST', '/auth/google/register', {
            nickname: '구글 신규',
            role: 'admin',
        });
        assert.equal(extra.status, 400);
        const created = await request('POST', '/auth/google/register', { nickname: '구글 신규' });
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.user.status, 'pending');
        assert.equal(created.json.user.canManage, false);
    });

    it('POST /auth/kakao/register — 카카오도 같은 방식으로 가입', async () => {
        const request = client();
        const callback = await authorize(request, 'kakao', 900001);
        assert.equal(callback.headers.get('location'), '/register?kakao=register');
        const created = await request('POST', '/auth/kakao/register', { nickname: '카카오 신규' });
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.user.status, 'pending');
    });

    for (const provider of ['kakao', 'google']) {
        const identity = provider === 'kakao' ? 700001 : 'google-student';

        // 각 테스트가 자기 계정을 연결하므로 복구만 골라 실행해도 된다.
        async function linkStudent() {
            await freshData();
            const student = await login('student');
            const linked = await authorize(student, provider, identity, 'link');
            assert.equal(linked.status, 303, linked.json?.message);
            assert.equal(linked.headers.get('location'), '/user');
            return student;
        }

        it(`GET /auth/${provider}/link — 로그인한 회원만 계정을 연결한다`, async () => {
            assert.equal((await client()('GET', `/auth/${provider}/link`)).status, 401);
            const student = await linkStudent();
            assert.equal((await student('GET', `/auth/${provider}/status`)).json.linked, true);
        });

        it(`GET /auth/${provider}/callback — 연결된 승인 계정으로 로그인한다`, async () => {
            await linkStudent();
            const request = client();
            const callback = await authorize(request, provider, identity);
            assert.equal(callback.status, 303, callback.json?.message);
            assert.equal(callback.headers.get('location'), '/courses');
            const status = await request('GET', '/auth/status');
            assert.equal(status.status, 200);
            assert.equal(status.json.loggedIn, true);
            assert.equal(status.json.user.username, 'student');
        });

        it(`GET /auth/${provider}/callback — 검색에서 시작한 로그인은 같은 검색어로 돌아간다`, async () => {
            await linkStudent();
            const q = '정수 & 유리수 + 기출 #1';
            const response = await authorize(client(), provider, identity, '', q);
            assert.equal(response.headers.get('location'), '/?' + new URLSearchParams({ q }));
        });

        it(`GET /auth/${provider}/recover + POST /auth/reset — 연결 계정 인증 후 비밀번호 재설정`, async () => {
            await linkStudent();
            const request = client();
            const verified = await authorize(request, provider, identity, 'recover');
            assert.equal(verified.headers.get('location'), `/reset?verified=${provider}`);
            const status = await request('GET', '/auth/reset/status');
            assert.deepEqual(status.json, { verified: true, provider, revision: 0 });

            const reset = await request('POST', '/auth/reset', { password: 'changed-password-1' });
            assert.equal(reset.status, 200, reset.json?.message);
            await login('student', 'changed-password-1');
            // 한 번 쓴 인증으로 다시 바꿀 수 없다.
            assert.equal(
                (await request('POST', '/auth/reset', { password: 'another-password-1' })).status,
                400,
            );
        });
    }
});
