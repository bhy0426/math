const { after, before, describe, it } = require('mocha');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const net = require('node:net');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const { promisify } = require('node:util');
require('./database-env');

process.env.SESSION_SECRET = randomUUID();
process.env.TEST_PASSWORD = randomUUID();
process.env.FFMPEG_PATH = path.resolve('.local/test-no-ffmpeg');
const uploadDir = path.join(tmpdir(), 'mathsite-session-test-' + randomUUID());
process.env.UPLOAD_DIR = uploadDir;

const { WebSession, sequelize } = require('../src/models');
const { MySqlSessionStore, removeExpiredSessions } = require('../src/modules/auth/session-store');
const { client, loginPath } = require('./http-client');
const { resetData } = require('./reset-data');

async function availablePort() {
    const listener = net.createServer().listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const { port } = listener.address();
    await new Promise((resolve, reject) =>
        listener.close((error) => (error ? reject(error) : resolve())),
    );
    return port;
}

describe('MySQL 로그인 세션', function () {
    let child, baseUrl;
    const request = client(() => baseUrl);

    async function startServer() {
        const port = await availablePort();
        baseUrl = 'http://127.0.0.1:' + port;
        child = spawn(process.execPath, ['src/server.js'], {
            env: { ...process.env, PORT: String(port) },
            stdio: ['ignore', 'ignore', 'pipe'],
            windowsHide: true,
        });
        let errors = '';
        child.stderr.on('data', (chunk) => {
            errors += chunk;
        });
        for (let attempt = 0; attempt < 100; attempt++) {
            if (child.exitCode !== null || child.signalCode !== null) break;
            const response = await request('GET', '/auth/status').catch(() => null);
            if (response?.status === 200) return;
            await wait(100);
        }
        assert.fail('시험 서버가 준비되지 않았습니다. ' + errors);
    }

    async function stopServer() {
        if (!child || child.exitCode !== null || child.signalCode !== null) return;
        const exited = once(child, 'exit');
        child.kill();
        await exited;
    }

    async function login(email) {
        const guest = client(() => baseUrl);
        const result = await guest('POST', loginPath(email), {
            email,
            password: process.env.TEST_PASSWORD,
        });
        assert.equal(result.status, 200, result.json?.message);
        const signedCookie = result.headers
            .getSetCookie()
            .find((value) => value.startsWith('mathsite.sid='));
        assert.ok(signedCookie);
        return { id: result.json.user.id, headers: { Cookie: signedCookie.split(';')[0] } };
    }

    before(async () => {
        await resetData();
    });

    after(async () => {
        await stopServer();
        await sequelize.close();
        await fs.rm(uploadDir, { recursive: true, force: true });
    });

    it('실제 서버 재시작 뒤 같은 쿠키를 사용하고 로그아웃·정지 시 차단한다', async () => {
        await startServer();
        const student = await login('student@mathsite.local');
        const admin = await login('admin@mathsite.local');
        const firstPid = child.pid;
        assert.equal((await request('GET', '/user', undefined, student.headers)).status, 200);
        await stopServer();
        await startServer();
        assert.notEqual(child.pid, firstPid);

        const restored = await request('GET', '/user', undefined, student.headers);
        assert.equal(restored.status, 200);
        assert.equal(restored.json.user.id, student.id);
        assert.equal(
            (await request('POST', '/auth/logout', undefined, student.headers)).status,
            200,
        );
        assert.equal((await request('GET', '/user', undefined, student.headers)).status, 401);

        const freshStudent = await login('student@mathsite.local');
        assert.equal((await request('GET', '/user', undefined, freshStudent.headers)).status, 200);
        const statusPath = '/manager/users/' + student.id + '/status';
        for (const status of ['suspended', 'active']) {
            const updated = await request('PATCH', statusPath, { status }, admin.headers);
            assert.equal(updated.status, 200, updated.json?.message);
            assert.equal(
                (await request('GET', '/user', undefined, freshStudent.headers)).status,
                401,
            );
        }
        const relogged = await login('student@mathsite.local');
        assert.equal((await request('GET', '/user', undefined, relogged.headers)).status, 200);
        await stopServer();
    });

    it('HTTPS 프록시 뒤에서는 로그인과 로그아웃 쿠키에 Secure를 적용한다', async () => {
        await startServer();
        try {
            const guest = client(() => baseUrl);
            const headers = {
                'X-Forwarded-Proto': 'https',
                Origin: baseUrl.replace('http:', 'https:'),
            };
            const login = await guest(
                'POST',
                '/auth/login',
                {
                    email: 'student@mathsite.local',
                    password: process.env.TEST_PASSWORD,
                },
                headers,
            );
            assert.equal(login.status, 200);
            assert.match(login.headers.getSetCookie()[0], /; Secure(?:;|$)/);
            const logout = await guest('POST', '/auth/logout', undefined, headers);
            assert.equal(logout.status, 200);
            assert.match(logout.headers.getSetCookie()[0], /; Secure(?:;|$)/);
        } finally {
            await stopServer();
        }
    });

    it('반복 실패한 로그인 식별자는 429와 재시도 시간을 받고 다른 계정은 로그인된다', async () => {
        await startServer();
        try {
            const guest = client(() => baseUrl);
            for (let count = 0; count < 8; count++) {
                assert.equal(
                    (
                        await guest('POST', '/auth/login', {
                            identifier: count % 2 ? ' FICTIONAL_LOGIN ' : 'fictional_login',
                            password: 'invalid-password',
                        })
                    ).status,
                    401,
                );
            }
            const blocked = await guest('POST', '/auth/login', {
                email: 'Fictional_Login',
                password: 'invalid-password',
            });
            assert.equal(blocked.status, 429);
            assert.ok(Number(blocked.headers.get('retry-after')) > 0);
            await login('student@mathsite.local');
        } finally {
            await stopServer();
        }
    });

    it('한 회원의 아이디와 이메일이 제한을 공유하고 서버 재시작 뒤에도 유지된다', async () => {
        await startServer();
        const guest = client(() => baseUrl);
        for (let count = 0; count < 8; count++) {
            const result = await guest('POST', '/auth/login', {
                identifier: count % 2 ? 'student' : 'student@mathsite.local',
                password: 'invalid-password',
            });
            assert.equal(result.status, 401);
        }
        await stopServer();
        await startServer();
        for (const identifier of ['student', 'student@mathsite.local']) {
            const result = await guest('POST', '/auth/login', {
                identifier,
                password: process.env.TEST_PASSWORD,
            });
            assert.equal(result.status, 429);
            assert.ok(Number(result.headers.get('retry-after')) > 0);
        }
        await login('viewer@mathsite.local');
        await stopServer();
    });

    it('로그아웃 뒤 늦게 끝난 저장이 폐기한 세션을 복구하지 않는다', async () => {
        const store = new MySqlSessionStore();
        const set = promisify(store.set).bind(store);
        const get = promisify(store.get).bind(store);
        const destroy = promisify(store.destroy).bind(store);
        const id = randomUUID();
        await set(id, { userId: 1 });
        assert.deepEqual(await get(id), { userId: 1 });
        await destroy(id);
        await set(id, { userId: 1 });
        assert.equal(await get(id), null);
    });

    it('만료 세션은 삭제 전에도 사용할 수 없고 정리 시 DB에서 제거한다', async () => {
        const store = new MySqlSessionStore();
        const id = randomUUID();
        const where = { token_hash: createHash('sha256').update(id).digest('hex') };
        await promisify(store.set).call(store, id, { userId: 1 });
        await WebSession.update({ expires_at: new Date(Date.now() - 60_000) }, { where });
        assert.equal(await promisify(store.get).call(store, id), null);
        await removeExpiredSessions();
        assert.equal(await WebSession.count({ where }), 0);
    });
});
