const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { Script } = require('node:vm');

const helpers = require('../src/shared/helpers');
const password = require('../src/modules/auth/password');

const scriptPath = require.resolve('../scripts/init-db');
const initDb = new Script(readFileSync(scriptPath, 'utf8'), { filename: scriptPath });
const adminPassword = 'mathsite-test-password';

async function runInitDb({ userCount = 0, env = {} } = {}) {
    const module = { exports: {} };
    const process = {
        exitCode: 0,
        env: {
            ADMIN_EMAIL: 'admin@example.test',
            ADMIN_PASSWORD: adminPassword,
            ...env,
        },
    };
    const created = [];
    const transaction = {};
    const policy = {
        master_user_id: null,
        async update(values, options) {
            assert.equal(options.transaction, transaction);
            this.master_user_id = values.master_user_id;
        },
    };
    const errors = [];
    let closed = false;
    let userCounts = 0;

    const dependencies = {
        '../src/models': {
            sequelize: {
                transaction: (run) => run(transaction),
                async close() {
                    closed = true;
                },
            },
            Role: {
                async findOrCreate() {},
                async findOne({ where }) {
                    assert.equal(where.code, 'admin');
                    return { id: 9 };
                },
            },
            User: {
                async count() {
                    userCounts += 1;
                    return userCount;
                },
                async create(account, options) {
                    assert.equal(options.transaction, transaction);
                    created.push(account);
                    return { id: 42 };
                },
            },
        },
        '../src/shared/helpers': helpers,
        '../src/modules/auth/password': password,
        '../database/migrate': { migrate: async () => ({ duplicateNicknames: false }) },
        '../src/modules/user/member-fields.service': { ensureFieldDefaults: async () => {} },
        '../src/modules/auth/login-options.service': { ensureProviderDefaults: async () => {} },
        '../src/modules/manager/management-policy.service': {
            initializeManagementPolicy: async () => {},
            lockManagementPolicy: async (tx) => {
                assert.equal(tx, transaction);
                return policy;
            },
        },
    };

    function requireFromTest(name) {
        assert.ok(Object.hasOwn(dependencies, name), 'Unexpected dependency: ' + name);
        return dependencies[name];
    }
    requireFromTest.main = module;

    await initDb.runInNewContext({
        module,
        process,
        require: requireFromTest,
        console: { log() {}, error: (message) => errors.push(message) },
    });
    assert.ok(closed, '초기화가 끝나면 연결을 닫아야 한다.');
    return { code: process.exitCode, created, errors, userCounts, master: policy.master_user_id };
}

describe('첫 관리자 초기화 스크립트 (DB 없이)', () => {
    it('회원이 0명이면 설정을 검증해 활성 관리자 계정을 만든다', async () => {
        const result = await runInitDb({
            env: { ADMIN_NICKNAME: '  시험 관리자  ', ADMIN_USERNAME: 'TEST_ADMIN' },
        });
        assert.equal(result.code, 0, result.errors.join('\n'));
        assert.equal(result.created.length, 1);
        assert.equal(result.master, 42);
        const admin = result.created[0];
        assert.equal(admin.nickname, '시험 관리자');
        assert.equal(admin.email, 'admin@example.test');
        assert.equal(admin.username, 'test_admin');
        assert.equal(admin.role_id, 9);
        assert.equal(admin.status, 'active');
        assert.equal(admin.password_login_enabled, true);
        assert.ok(await password.verifyPassword(adminPassword, admin.password_hash));
    });

    it('닉네임과 아이디를 생략하면 기본 닉네임으로 계정을 만든다', async () => {
        const result = await runInitDb();
        assert.equal(result.code, 0, result.errors.join('\n'));
        assert.equal(result.created.length, 1);
        assert.equal(result.created[0].nickname, '관리자');
        assert.equal(result.created[0].username, null);
    });

    it('기존 회원이 있으면 관리자를 추가하지 않는다', async () => {
        const result = await runInitDb({ userCount: 1 });
        assert.equal(result.code, 0);
        assert.equal(result.userCounts, 1);
        assert.equal(result.master, null);
        assert.equal(result.created.length, 0);
    });

    it('필수 초기 관리자 설정을 생략하면 회원 조회와 생성을 건너뛴다', async () => {
        for (const key of ['ADMIN_EMAIL', 'ADMIN_PASSWORD']) {
            const result = await runInitDb({ env: { [key]: '' } });
            assert.equal(result.code, 0);
            assert.equal(result.userCounts, 0);
            assert.equal(result.created.length, 0);
        }
    });

    it('서버 초기화에서 이메일 없이 아이디와 비밀번호로 첫 마스터를 등록한다', async () => {
        const result = await runInitDb({ env: { ADMIN_USERNAME: 'admin', ADMIN_EMAIL: '' } });
        assert.equal(result.master, 42);
        assert.equal(result.created[0].username, 'admin');
        assert.equal(result.created[0].email, null);
    });
    it('초기 관리자 비밀번호가 너무 짧으면 계정과 마스터 권한을 만들지 않는다', async () => {
        const result = await runInitDb({ env: { ADMIN_PASSWORD: 'short' } });
        assert.equal(result.code, 1);
        assert.equal(result.created.length, 0);
        assert.equal(result.master, null);
    });

    it('잘못된 닉네임을 거절하고 관리자 계정을 만들지 않는다', async () => {
        const result = await runInitDb({ env: { ADMIN_NICKNAME: '가'.repeat(81) } });
        assert.equal(result.code, 1);
        assert.equal(result.created.length, 0);
        assert.match(result.errors[0], /닉네임/);
    });
});
