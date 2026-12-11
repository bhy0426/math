const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { describe, it, before, after } = require('mocha');
require('./database-env');
process.env.TEST_PASSWORD = crypto.randomBytes(24).toString('hex');
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const { sequelize, User, SignupCode } = require('../src/models');
const { resetData } = require('./reset-data');
const { client } = require('./http-client');
const app = require('../src/app');

describe('가입 항목별 중복 확인', () => {
    let server, guest;
    function check(field, value) {
        return guest('POST', '/auth/register/check', { field, value });
    }
    before(async () => {
        await resetData();
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        guest = client(() => `http://127.0.0.1:${server.address().port}`);
    });
    after(async () => {
        if (server) {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        }
        await sequelize.close();
    });

    it('닉네임이 비어 있거나 이미 사용 중이면 확인을 거절한다', async () => {
        const usersBefore = await User.count();
        const ok = await check('nickname', '새 회원');
        assert.equal(ok.status, 200);
        assert.equal(ok.json.available, true);
        assert.equal((await check('nickname', ' 시청 허용 학생 ')).status, 409);
        assert.equal((await check('nickname', ' ')).status, 400);
        assert.equal(await User.count(), usersBefore);
        assert.equal(await SignupCode.count(), 0);
    });

    it('가입에서 입력받지 않는 아이디·이메일은 중복 확인 대상이 아니다', async () => {
        for (const [field, value] of [
            ['username', 'student'],
            ['email', 'student@mathsite.local'],
        ]) {
            assert.equal((await check(field, value)).status, 404);
        }
    });
});
