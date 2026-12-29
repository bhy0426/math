const { describe, it, before, beforeEach, after } = require('mocha');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { parse } = require('dotenv');
require('./database-env');

// 독립된 테스트 프로세스에서만 임시 설정 파일과 합성 키를 사용한다.
const directory = path.join(os.tmpdir(), 'mathsite-social-' + randomUUID());
const file = path.join(directory, '.env');
const password = randomUUID();
process.env.TEST_PASSWORD = password;
process.env.SESSION_SECRET = randomUUID();
process.env.UPLOAD_DIR = path.join(directory, 'uploads');
process.env.LOGIN_ATTEMPT_LIMIT = '3';
const initial = {
    KAKAO_REST_API_KEY: randomUUID(),
    KAKAO_CLIENT_SECRET: randomUUID(),
    GOOGLE_CLIENT_ID: randomUUID() + '.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: randomUUID(),
};
Object.assign(process.env, initial);
const replacement = { clientId: randomUUID(), clientSecret: randomUUID() };
const { sequelize, User, SocialAccount, ManagementPolicy } = require('../src/models');
const { resetData } = require('./reset-data');
const { client, loginPath } = require('./http-client');
const { socialConfig } = require('../src/modules/auth/social.config');
const { envStore } = require('../src/modules/auth/social-env');
const { sealRequest } = require('../shared/key-envelope.mjs');
const app = require('../src/app');

const originalFile = envStore.file;
const fieldsUrl = '/manager/member-fields';
const keysUrl = '/manager/social-keys/';
const readFile = () => fs.readFile(file, 'utf8');
const browser = () => client(() => origin);
let server, origin, master, settings, callbacks, originalText;

function assertHidden(value) {
    const encoded = JSON.stringify(value);
    for (const key of [password, ...Object.values(initial), ...Object.values(replacement)])
        assert.ok(!encoded.includes(key), '응답 또는 암호화 요청에 평문이 들어 있습니다.');
}

async function login(identifier, promoted = false) {
    const request = browser();
    const response = await request('POST', loginPath(identifier, promoted), {
        identifier,
        password,
    });
    assert.equal(response.status, 200);
    assertHidden(response.json);
    return request;
}

function revision(provider) {
    return settings.providers.find((item) => item.key === provider).revision;
}

async function seal(provider, action, values = {}) {
    const envelope = await sealRequest(settings.keyAccess.publicKey, provider, action, {
        password,
        ...values,
    });
    assertHidden(envelope.body);
    return envelope;
}

async function reveal(provider, request = master, values = {}) {
    const { body, open } = await seal(provider, 'reveal', values);
    const response = await request('POST', keysUrl + provider + '/reveal', body, {
        Origin: origin,
    });
    assertHidden(response.json);
    if (response.status === 200) {
        assert.match(response.headers.get('cache-control'), /no-store/);
        return { status: 200, keys: await open(response.json) };
    }
    return response;
}

async function save(provider, values = replacement, request = master) {
    const { body } = await seal(provider, 'save', { revision: revision(provider), ...values });
    const response = await request('PUT', keysUrl + provider, body, { Origin: origin });
    assertHidden(response.json);
    return response;
}

describe('마스터의 소셜 로그인 키 관리', () => {
    before(async () => {
        await fs.mkdir(directory, { recursive: true, mode: 0o700 });
        envStore.file = () => file;
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        origin = 'http://127.0.0.1:' + server.address().port;
        callbacks = {
            kakao: origin + '/auth/kakao/callback',
            google: origin + '/auth/google/callback',
        };
    });

    beforeEach(async () => {
        const config = {
            APP_URL: origin,
            ...initial,
            KAKAO_REDIRECT_URI: callbacks.kakao,
            GOOGLE_REDIRECT_URI: callbacks.google,
        };
        Object.assign(process.env, config);
        originalText = [
            '# 시험 설정 유지',
            'UNRELATED="value with spaces"',
            ...Object.entries(config).map(([key, value]) => key + '=' + value),
            '',
        ].join('\n');
        await fs.writeFile(file, originalText, { mode: 0o600 });
        await resetData();
        const account = await User.findOne({ where: { username: 'admin' } });
        await account.update({ password_login_enabled: true });
        await ManagementPolicy.update({ master_user_id: account.id }, { where: { id: 1 } });
        master = await login('admin');
        const response = await master('GET', fieldsUrl);
        assert.equal(response.status, 200);
        assertHidden(response.json);
        settings = response.json;
    });

    after(async () => {
        server?.closeAllConnections();
        if (server) await new Promise((resolve) => server.close(resolve));
        envStore.file = originalFile;
        await sequelize.close();
        await fs.rm(directory, { recursive: true, force: true });
    });

    it('초기 화면과 로그인 상태는 키를 노출하지 않고 마스터에게만 전송용 공개키를 준다', async () => {
        assert.ok(settings.keyAccess.publicKey);
        assert.deepEqual(settings.keyAccess.callbacks, callbacks);
        const urls = ['/auth/fields', '/auth/status', '/auth/kakao/status', '/auth/google/status'];
        for (const url of urls) {
            const response = await browser()('GET', url);
            assert.equal(response.status, 200);
            assertHidden(response.json);
            assert.ok(!response.json.keyAccess);
        }
        const admin = await User.findOne({ where: { username: 'admin' } });
        await User.update({ role_id: admin.role_id }, { where: { username: 'viewer' } });
        const manager = await login('viewer', true);
        const fields = await manager('GET', fieldsUrl);
        assert.equal(fields.status, 200);
        assert.ok(!fields.json.keyAccess);
        assertHidden(fields.json);
        for (const [request, code] of [
            [browser(), 401],
            [await login('student'), 403],
            [manager, 403],
        ]) {
            assert.equal((await reveal('kakao', request)).status, code);
            assert.equal((await save('google', replacement, request)).status, code);
        }
        await ManagementPolicy.update({ master_user_id: null }, { where: { id: 1 } });
        assert.ok(!(await master('GET', fieldsUrl)).json.keyAccess);
        assert.equal((await reveal('google')).status, 403);
        assert.equal((await save('kakao')).status, 403);
        assert.ok((await readFile()) === originalText);
    });

    it('다른 관리자는 마스터의 아이디와 닉네임을 바꿀 수 없고 본인은 수정할 수 있다', async () => {
        const admin = await User.findOne({ where: { username: 'admin' } });
        await User.update({ role_id: admin.role_id }, { where: { username: 'viewer' } });
        const manager = await login('viewer', true);
        const url = '/manager/users/' + admin.id;
        const patch = { username: 'changed_admin', nickname: '새 원장' };
        assert.equal((await manager('PATCH', url, patch)).status, 403);
        await admin.reload();
        assert.equal(admin.username, 'admin');
        assert.notEqual(admin.nickname, patch.nickname);
        assert.equal((await master('PATCH', '/user', patch)).status, 200);
        await admin.reload();
        assert.equal(admin.username, patch.username);
        assert.equal(admin.nickname, patch.nickname);
    });

    it('마스터 비밀번호로 조회하고 저장하면 재시작 없이 새 키를 사용하며 다른 설정은 유지한다', async () => {
        const kakao = await reveal('kakao');
        assert.equal(kakao.status, 200);
        assert.ok(kakao.keys.clientId === initial.KAKAO_REST_API_KEY);
        assert.ok(kakao.keys.clientSecret === initial.KAKAO_CLIENT_SECRET);
        const result = await save('google');
        assert.equal(result.status, 200);
        assert.match(result.headers.get('cache-control'), /no-store/);
        assert.equal(result.json.configured, true);
        assert.equal(result.json.revision, revision('google') + 1);
        const text = await readFile();
        assert.ok(text.includes('# 시험 설정 유지'));
        assert.ok(text.includes('UNRELATED="value with spaces"'));
        const stored = parse(text);
        assert.ok(stored.KAKAO_REST_API_KEY === initial.KAKAO_REST_API_KEY);
        assert.ok(stored.KAKAO_CLIENT_SECRET === initial.KAKAO_CLIENT_SECRET);
        assert.ok(stored.GOOGLE_CLIENT_ID === replacement.clientId);
        assert.ok(stored.GOOGLE_CLIENT_SECRET === replacement.clientSecret);
        assert.ok(socialConfig('google').clientId === replacement.clientId);
        assert.ok(socialConfig('google').clientSecret === replacement.clientSecret);
        const google = await reveal('google');
        assert.equal(google.status, 200);
        assert.ok(google.keys.clientId === replacement.clientId);
        assert.ok(google.keys.clientSecret === replacement.clientSecret);
        assert.equal((await save('google', kakao.keys)).status, 409);
        settings = (await master('GET', fieldsUrl)).json;
        assertHidden(settings);
        assert.equal(revision('google'), result.json.revision);
        assert.equal((await save('google')).status, 200);
    });

    it('등록이 끝나지 않은 제공자는 조회할 수 없고 등록을 마치면 바로 사용할 수 있다', async () => {
        delete process.env.KAKAO_CLIENT_SECRET;
        await fs.writeFile(file, originalText.replace(/^KAKAO_CLIENT_SECRET=.*\n/m, ''));
        assert.equal((await reveal('kakao')).status, 404);
        assert.equal((await save('kakao')).status, 200);
        assert.equal((await browser()('GET', '/auth/kakao/status')).json.configured, true);
    });

    it('출처 누락·평문·변조·다른 용도·재전송을 거절한다', async () => {
        const url = keysUrl + 'kakao/reveal';
        const headers = { Origin: origin };
        const { body } = await seal('kakao', 'reveal');
        assert.equal((await master('POST', url, body)).status, 403);
        assert.equal((await master('POST', url, { password }, headers)).status, 400);
        assert.equal((await master('PUT', keysUrl + 'google', {}, headers)).status, 400);
        const plain = { ...replacement, password, revision: revision('google') };
        assert.equal((await master('PUT', keysUrl + 'google', plain, headers)).status, 400);
        const changed = Buffer.from(body.data, 'base64');
        changed[0] ^= 1;
        const broken = { ...body, data: changed.toString('base64') };
        assert.equal((await master('POST', url, broken, headers)).status, 400);
        const other = await seal('google', 'reveal');
        assert.equal((await master('POST', url, other.body, headers)).status, 400);
        const fresh = await seal('kakao', 'reveal');
        assert.equal((await master('POST', url, fresh.body, headers)).status, 200);
        assert.equal((await master('POST', url, fresh.body, headers)).status, 409);
        assert.ok((await readFile()) === originalText);
    });

    it('형식에 맞지 않는 설정과 외부에서 바뀐 파일을 덮어쓰지 않는다', async () => {
        for (const values of [{ clientId: 'short' }, { clientSecret: 'short' }, { revision: -1 }])
            assert.equal((await save('kakao', { ...replacement, ...values })).status, 400);
        assert.ok((await readFile()) === originalText);
        for (const changed of [
            originalText.replace(initial.KAKAO_CLIENT_SECRET, randomUUID()),
            originalText + 'KAKAO_CLIENT_SECRET=' + initial.KAKAO_CLIENT_SECRET + '\n',
        ]) {
            await fs.writeFile(file, changed);
            assert.equal((await save('kakao')).status, 409);
            assert.ok((await readFile()) === changed);
            assert.ok(socialConfig('kakao').clientSecret === initial.KAKAO_CLIENT_SECRET);
        }
    });

    it('앱 ID 변경으로 학생의 마지막 로그인 수단이 사라지면 저장하지 않는다', async () => {
        const student = await User.findOne({ where: { username: 'student' } });
        await student.update({ password_login_enabled: false });
        await SocialAccount.create({
            user_id: student.id,
            provider: 'kakao',
            provider_user_id: '12345678',
            app_key_hash: socialConfig('kakao').appKeyHash,
        });
        assert.equal((await save('kakao')).status, 409);
        assert.ok((await readFile()) === originalText);
        assert.ok(socialConfig('kakao').clientId === initial.KAKAO_REST_API_KEY);
        const rotateSecret = { ...replacement, clientId: initial.KAKAO_REST_API_KEY };
        assert.equal((await save('kakao', rotateSecret)).status, 200);
    });

    it('잘못된 비밀번호로 조회·저장을 반복하면 시도를 제한한다', async () => {
        const wrong = { password: randomUUID() };
        assert.equal((await reveal('kakao', master, wrong)).status, 403);
        assert.equal((await save('google', { ...replacement, ...wrong })).status, 403);
        assert.equal((await reveal('google', master, wrong)).status, 403);
        assert.equal((await reveal('kakao', master, wrong)).status, 429);
        assert.ok((await readFile()) === originalText);
    });
});
