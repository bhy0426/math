// 내 정보 API: /api/user
const assert = require('node:assert/strict');
const { describe, it, before } = require('mocha');
const { client, login, freshData } = require('./context');

describe('User API (/api/user)', () => {
    let student;
    before(async () => {
        await freshData();
        student = await login('student');
    });

    it('GET /user — 로그인한 회원 정보, 비로그인은 401', async () => {
        assert.equal((await client()('GET', '/user')).status, 401);
        const response = await student('GET', '/user');
        assert.equal(response.status, 200);
        assert.equal(response.json.user.username, 'student');
        assert.equal(response.json.user.role, 'student');
        assert.equal(response.json.user.canManage, false);
        assert.equal('password_hash' in response.json.user, false);
    });

    it('PATCH /user — 닉네임 수정, 중복·변경 불가 항목은 거절', async () => {
        assert.equal((await client()('PATCH', '/user', { nickname: '손님' })).status, 401);
        const edited = await student('PATCH', '/user', { nickname: '바뀐 학생' });
        assert.equal(edited.status, 200, edited.json?.message);
        assert.equal(edited.json.user.nickname, '바뀐 학생');
        assert.equal((await student('GET', '/user')).json.user.nickname, '바뀐 학생');

        assert.equal((await student('PATCH', '/user', { nickname: '예제 원장' })).status, 409);
        assert.equal(
            (await student('PATCH', '/user', { email: 'cannot-change@example.test' })).status,
            400,
        );
        assert.equal((await student('PATCH', '/user', { username: '1234' })).status, 400);
        assert.equal((await student('PATCH', '/user', {})).status, 400);
    });
});
