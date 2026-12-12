const { describe, it, before, after } = require('mocha');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { execFileSync } = require('node:child_process');
const { DataTypes } = require('sequelize');
require('./database-env');
process.env.UPLOAD_DIR = path.resolve('.local/features-uploads');
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
process.env.TEST_PASSWORD = crypto.randomBytes(24).toString('hex');
process.env.NGINX_RUNTIME_DIR = path.resolve('.local/nginx-features');
const {
    sequelize,
    User,
    Course,
    Lecture,
    Role,
    MemberField,
    SignupCode,
    LectureAccess,
    Board,
} = require('../src/models');
const { resetData } = require('./reset-data');
const { migrate } = require('../database/migrate');
const { hlsRoot, resumeConversions, waitForConversions } = require('../src/modules/courses/video');
const { client } = require('./http-client');
const app = require('../src/app');
let server, base, admin, student, viewer, courseId, studentId, lectureId, mediaUrl;
let nginxRunning = false;

async function login(request, email) {
    const response = await request('POST', '/auth/login', {
        email,
        password: process.env.TEST_PASSWORD,
    });
    assert.equal(response.status, 200);
    return response.json.user;
}

async function freePort() {
    const probe = net.createServer();
    await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    return port;
}

describe('추가 기능과 FFmpeg·Nginx 통합', () => {
    before(async () => {
        await resetData();
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        base = `http://127.0.0.1:${server.address().port}`;
        admin = client(() => base);
        student = client(() => base);
        viewer = client(() => base);
        await login(admin, 'admin@mathsite.local');
        studentId = (await login(student, 'student@mathsite.local')).id;
        await login(viewer, 'viewer@mathsite.local');
        courseId = (
            await Course.findAll({ attributes: ['id'], order: [['id', 'ASC']], raw: true })
        )[0].id;
    });

    after(async () => {
        if (nginxRunning)
            execFileSync(process.execPath, ['scripts/nginx.js', 'stop'], {
                env: process.env,
                windowsHide: true,
            });
        await waitForConversions();
        if (server) {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        }
        await sequelize.close();
        for (const name of ['features-uploads']) {
            const target = path.resolve('.local', name);
            assert.equal(path.dirname(target), path.resolve('.local'));
            await fs.rm(target, { recursive: true, force: true });
        }
    });

    it('기간 제약과 공지 정렬 인덱스를 재실행해도 유지하며 잘못된 기간을 차단한다', async () => {
        const lecture = await Lecture.findOne();
        const now = new Date();
        await migrate();
        await migrate();
        const indexes = await sequelize.getQueryInterface().showIndex(Board.getTableName());
        const ordering = indexes.find(({ name }) => name === 'boards_pinned_order');
        assert.deepEqual(
            ordering.fields.map(({ attribute }) => attribute),
            ['is_pinned', 'id', 'title'],
        );
        await assert.rejects(
            LectureAccess.update(
                { starts_at: now, expires_at: now },
                { where: { lecture_id: lecture.id } },
            ),
            (error) => error.original?.code === 'ER_CHECK_CONSTRAINT_VIOLATED',
        );
    });

    it('영상 상태 제약과 강좌별 강의 순서 인덱스를 설치한다', async () => {
        const table = { tableName: 'lectures', schema: sequelize.config.database };
        const mapping = sequelize.getQueryInterface();
        const constraints = await mapping.showConstraint(table, 'lectures_valid_video_status');
        assert.equal(constraints.length, 1);
        const ordering = (await mapping.showIndex('lectures')).find(
            (item) => item.name === 'lectures_course_position',
        );
        assert.deepEqual(
            ordering.fields.map((field) => field.attribute),
            ['course_id', 'position', 'id'],
        );
        const lecture = await Lecture.findOne();
        await assert.rejects(
            Lecture.update({ video_status: 'UNSUPPORTED' }, { where: { id: lecture.id } }),
            (error) => error.original?.code === 'ER_CHECK_CONSTRAINT_VIOLATED',
        );
    });

    it('마이그레이션 반복 시 기존 회원·강좌 유지', async () => {
        const before = await User.findAll({
            attributes: ['id', 'email'],
            order: [['id', 'ASC']],
            raw: true,
        });
        await migrate();
        await migrate();
        assert.deepEqual(
            await User.findAll({ attributes: ['id', 'email'], order: [['id', 'ASC']], raw: true }),
            before,
        );
    });

    it('구형 발송 시각 열을 수정해 기존 인증 이력을 보존한다', async () => {
        const mapping = sequelize.getQueryInterface();
        const table = SignupCode.getTableName();
        const email = 'existing-code@example.test';
        await SignupCode.create({
            email,
            session_hash: 'a'.repeat(64),
            code_hash: 'b'.repeat(64),
            attempts: 0,
            expires_at: new Date(Date.now() + 60000),
            sent_at: new Date(),
        });
        const existing = await SignupCode.findByPk(email, { raw: true });
        await mapping.changeColumn(table, 'sent_at', { type: DataTypes.DATE(3), allowNull: false });
        try {
            await migrate();
            await migrate();
            assert.equal((await mapping.describeTable(table)).sent_at.allowNull, true);
            assert.deepEqual(await SignupCode.findByPk(email, { raw: true }), existing);
        } finally {
            if (!(await mapping.describeTable(table)).sent_at.allowNull)
                await mapping.changeColumn(table, 'sent_at', {
                    type: DataTypes.DATE(3),
                    allowNull: true,
                });
        }
    });

    it('기존 중복 닉네임이 있어도 누락 테이블을 복구하고 회원을 보존', async () => {
        const mapping = sequelize.getQueryInterface();
        const target = await User.findOne({ where: { username: 'viewer' } });
        const previousNickname = target.nickname;
        const duplicate = (await User.findByPk(studentId)).nickname;
        const count = await User.count();
        await mapping.removeIndex('users', 'users_nickname_unique');
        try {
            await target.update({ nickname: duplicate });
            await MemberField.drop();
            assert.equal((await migrate()).duplicateNicknames, 1);
            assert.equal(await User.count(), count);
            assert.equal((await target.reload()).nickname, duplicate);
            assert.equal((await admin('GET', '/auth/fields')).status, 200);
            assert.equal(
                (await admin('PATCH', `/manager/users/${target.id}`, { nickname: duplicate }))
                    .status,
                200,
            );
            assert.equal(
                (
                    await client(() => base)('POST', '/auth/register/check', {
                        field: 'nickname',
                        value: duplicate,
                    })
                ).status,
                409,
            );
        } finally {
            await target.update({ nickname: previousNickname });
            await migrate();
        }
        assert.ok(
            (await mapping.showIndex('users')).some(
                (index) => index.name === 'users_nickname_unique',
            ),
        );
    });

    it('회원 상세·역할 CRUD·회원 삭제는 관리자만 가능', async () => {
        const created = await admin('POST', '/manager', { code: 'trial', name: '체험 학생' });
        assert.equal(created.status, 201);
        const roleId = created.json.roleId;
        assert.equal(
            (await admin('PATCH', '/manager', { roleId, name: '수정한 역할' })).status,
            200,
        );
        const studentRole = await Role.findOne({ where: { code: 'student' } });
        const account = await User.create({
            nickname: '삭제 대상',
            password_hash: 'synthetic-test-hash',
            password_login_enabled: false,
            role_id: studentRole.id,
            status: 'pending',
        });
        const id = account.id;
        assert.equal((await admin('PATCH', `/manager/users/${id}/role`, { roleId })).status, 200);
        assert.equal(
            (await admin('GET', `/manager/users/${id}`)).json.user.roleName,
            '수정한 역할',
        );
        const role = await admin('GET', `/manager/users/${id}/role`);
        assert.equal(role.status, 200);
        assert.deepEqual(role.json, { userId: id, roleId, role: 'trial', roleName: '수정한 역할' });

        const invalidProfile = { email: 'cannot-change@example.test' };
        assert.equal((await admin('PATCH', `/manager/users/${id}`, invalidProfile)).status, 400);
        assert.equal((await student('DELETE', `/manager/users/${id}`)).status, 403);
        assert.equal((await admin('DELETE', '/manager', { roleId })).status, 409);
        assert.equal((await admin('DELETE', `/manager/users/${id}`)).status, 200);
        assert.equal((await admin('PATCH', `/manager/users/${id}`, invalidProfile)).status, 404);
        assert.equal((await admin('DELETE', '/manager', { roleId })).status, 200);
    });

    it('팝업 공지 조회·해제, 학생의 팝업 설정 거절', async () => {
        const created = await admin('POST', '/boards', {
            title: '팝업 공지',
            content: '알림 내용',
            popupEnabled: true,
            isPinned: true,
        });
        assert.equal(created.status, 201);
        const id = created.json.board.id;
        assert.equal((await student('GET', '/boards/popup')).json.board.id, id);
        assert.equal(
            (await student('PATCH', '/boards/' + id, { popupEnabled: false })).status,
            403,
        );
        await admin('PATCH', '/boards/' + id, { popupEnabled: false });
        assert.equal((await student('GET', '/boards/popup')).json.board, null);
    });

    it('공식 채팅과 발송·가입 인증·관리자 메일 재설정 API를 제공하지 않는다', async () => {
        assert.equal((await admin('GET', '/info/settings')).status, 404);
        assert.equal((await admin('PATCH', '/info/settings', { channelUrl: '' })).status, 404);
        const before = await User.findByPk(studentId, { raw: true });
        for (const [method, endpoint] of [
            ['POST', '/auth/register/code'],
            ['POST', '/auth/register'],
            ['GET', '/manager/mail'],
            ['POST', '/manager/mail/verification'],
            ['GET', '/manager/broadcasts/recipients'],
            ['POST', '/manager/broadcasts'],
            ['POST', '/manager/users/' + studentId + '/password-reset'],
        ]) {
            assert.equal((await admin(method, endpoint)).status, 404, endpoint);
        }
        assert.equal((await viewer('POST', '/auth/reset', { token: 'old' })).status, 404);
        assert.deepEqual(await User.findByPk(studentId, { raw: true }), before);
    });

    it('학생이 내 정보에서 수정한 닉네임을 저장하고 다시 조회한다', async () => {
        const account = await User.findByPk(studentId);
        const originalNickname = account.nickname;
        const nickname = '프로필 수정 검증 학생';

        try {
            const result = await student('PATCH', '/user', { nickname });
            assert.equal(result.status, 200);
            assert.equal(result.json.user.id, studentId);
            assert.equal(result.json.user.nickname, nickname);
            assert.equal((await account.reload()).nickname, nickname);
            assert.equal((await student('GET', '/user')).json.user.nickname, nickname);
        } finally {
            await User.update({ nickname: originalNickname }, { where: { id: studentId } });
        }
    });

    it('프로필 수정은 중복된 닉네임과 아이디를 거절하고 이메일을 수정하지 않는다', async () => {
        const before = await User.findByPk(studentId);
        assert.equal(
            (await student('PATCH', '/user', { nickname: '시청 미허용 학생' })).status,
            409,
        );
        assert.equal((await student('PATCH', '/user', { username: 'viewer' })).status, 409);
        assert.equal(
            (await student('PATCH', '/user', { email: 'cannot-change@example.test' })).status,
            400,
        );
        assert.equal((await User.findByPk(studentId)).email, before.email);
        assert.equal('email' in (await student('GET', '/user')).json.user, false);
    });

    it('반복 PBKDF2·개별 salt·이전 scrypt 로그인 시 해시 갱신', async () => {
        const {
            hashPassword,
            verifyPassword,
            ITERATIONS,
        } = require('../src/modules/auth/password');
        const first = await hashPassword(process.env.TEST_PASSWORD);
        const second = await hashPassword(process.env.TEST_PASSWORD);
        assert.equal(ITERATIONS, 600000);
        assert.notEqual(first, second);
        assert.ok(first.startsWith('pbkdf2$sha256$600000$'));
        assert.equal(await verifyPassword(process.env.TEST_PASSWORD, first), true);
        assert.equal(await verifyPassword('wrong-password', first), false);
        assert.equal(await verifyPassword('wrong-password', 'broken-hash'), false);
        const salt = crypto.randomBytes(16).toString('hex');
        const legacy = await new Promise((resolve, reject) =>
            crypto.scrypt(process.env.TEST_PASSWORD, salt, 64, (error, value) =>
                error ? reject(error) : resolve(value),
            ),
        );
        const account = await User.findByPk(studentId);
        await account.update({ password_hash: `${salt}:${legacy.toString('hex')}` });
        await login(
            client(() => base),
            'student@mathsite.local',
        );
        const updated = await User.findByPk(studentId);
        assert.ok(updated.password_hash.startsWith('pbkdf2$sha256$600000$'));
    });

    it('해시 반복값을 바꿔도 기존 비밀번호를 검증하고 더 강한 해시는 낮추지 않는다', async () => {
        const { execFileSync } = require('node:child_process');
        const {
            hashPassword,
            verifyPassword,
            needsRehash,
        } = require('../src/modules/auth/password');
        const original = await hashPassword('synthetic-test-password');
        const output = execFileSync(
            process.execPath,
            [
                '-e',
                `const { hashPassword, verifyPassword, needsRehash } = require('./src/modules/auth/password');
            (async () => {
                const existing = process.argv[1];
                if (!needsRehash(existing) || !(await verifyPassword('synthetic-test-password', existing)))
                    process.exit(1);
                console.log(await hashPassword('synthetic-test-password'));
            })().catch(() => process.exit(1));`,
                original,
            ],
            { env: { ...process.env, PASSWORD_PBKDF2_ITERATIONS: '610000' }, encoding: 'utf8' },
        ).trim();
        assert.match(output, /^pbkdf2\$sha256\$610000\$/);
        assert.equal(await verifyPassword('synthetic-test-password', output), true);
        assert.equal(needsRehash(output), false);
    });

    it('기존 짧은 비밀번호도 로그인 후 반복 해시로 이전, 신규 짧은 암호는 거절', async () => {
        const short = 'old1';
        const salt = crypto.randomBytes(16).toString('hex');
        const legacy = crypto.scryptSync(short, salt, 64).toString('hex');
        const account = await User.findOne({ where: { username: 'viewer' } });
        await account.update({ password_hash: `${salt}:${legacy}` });
        const response = await client(() => base)('POST', '/auth/login', {
            identifier: 'viewer',
            password: short,
        });
        assert.equal(response.status, 200);
        assert.ok((await account.reload()).password_hash.startsWith('pbkdf2$sha256$600000$'));
        const { hashPassword } = require('../src/modules/auth/password');
        await assert.rejects(hashPassword(short), { status: 400 });
        await account.update({ password_hash: await hashPassword('ChangedPassword123') });
        const { loginSession } = require('../src/modules/auth/session');
        await assert.rejects(loginSession({}, account.id, account.session_version + 1), {
            status: 401,
        });
    });

    it('서버·마이그레이션·스크립트는 ORM을 사용하고 API 라우터는 DB를 직접 호출하지 않음', async () => {
        const { parsers } = require('prettier/plugins/babel');
        const sourceFiles = [];
        for (const directory of ['src', 'database', 'scripts']) {
            const names = await fs.readdir(directory, { recursive: true });
            sourceFiles.push(
                ...names
                    .filter((name) => name.endsWith('.js'))
                    .map((name) => path.join(directory, name)),
            );
        }
        for (const file of sourceFiles) {
            const source = await fs.readFile(file, 'utf8');
            const ast = await parsers.babel.parse(source);
            function inspect(node) {
                if (!node || typeof node !== 'object') return;
                if (node.type === 'CallExpression' && node.callee.name === 'require') {
                    const dependency = node.arguments[0]?.value || '';
                    assert.doesNotMatch(
                        dependency,
                        /^(?:mysql2?|mariadb)(?:\/|$)/,
                        `직접 DB 드라이버 사용: ${file}`,
                    );
                    if (file.endsWith('routes.js')) {
                        assert.doesNotMatch(
                            dependency,
                            /^(?:sequelize$)|(?:^|\/)(?:models|database)(?:\.js)?$/,
                            `라우터에서 DB 모듈 사용: ${file}`,
                        );
                    }
                }
                if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
                    const method = node.callee.property.name ?? node.callee.property.value;
                    assert.ok(
                        !['query', 'execute', 'literal'].includes(method),
                        `직접 DB 문장 호출: ${file}`,
                    );
                    if (
                        file.endsWith('routes.js') &&
                        !['service', 'stream', 'res'].includes(node.callee.object.name)
                    )
                        assert.ok(
                            ![
                                'findAll',
                                'findOne',
                                'findByPk',
                                'create',
                                'update',
                                'destroy',
                                'transaction',
                            ].includes(method),
                            `라우터 DB 동작: ${file}`,
                        );
                }
                if (file.endsWith('routes.js'))
                    assert.notEqual(
                        node.type,
                        'FunctionDeclaration',
                        `라우터 안의 기능 함수: ${file}`,
                    );
                for (const [key, value] of Object.entries(node)) {
                    if (['loc', 'comments', 'tokens'].includes(key)) continue;
                    if (Array.isArray(value)) value.forEach(inspect);
                    else if (value?.type) inspect(value);
                }
            }
            inspect(ast);
        }
    });

    it('다른 PC에만 원본이 있는 강의는 재개·재변환하지 않고 로컬 재생 가능 여부를 확인한다', async () => {
        const filename = crypto.randomUUID() + '.mp4';
        const row = await Lecture.create({
            course_id: courseId,
            title: '공유 DB의 영상',
            description: '다른 서버에서 올린 원본이 이 저장소에 없는 경우',
            video_file: filename,
            mime_type: 'video/mp4',
            video_status: 'PROCESSING',
        });
        const url = `/courses/${courseId}/lectures/${row.id}`;
        await resumeConversions();
        await waitForConversions();
        assert.equal((await row.reload()).video_status, 'PROCESSING');
        const key = crypto.randomUUID();
        await row.update({ video_status: 'READY', hls_key: key });
        assert.equal((await admin('POST', url + '/convert')).status, 404);
        assert.equal((await admin('POST', url + '/playback')).status, 404);
        assert.equal((await admin('GET', url + '/hls/' + key + '/index.m3u8')).status, 404);
        assert.equal((await row.reload()).video_status, 'READY');
        assert.equal(row.hls_key, key);
        await fs.copyFile(
            path.join(__dirname, 'fixtures/sample.mp4'),
            path.join(process.env.UPLOAD_DIR, filename),
        );
        assert.equal((await admin('POST', url + '/playback')).json.format, 'original');
        await admin('DELETE', url);
    });

    it('관리자가 변환에 실패한 강의를 다시 변환하면 HLS 재생이 준비된다', async () => {
        const filename = crypto.randomUUID() + '.mp4';
        const lecture = await Lecture.create({
            course_id: courseId,
            title: '수동 영상 변환 검사',
            description: '',
            video_file: filename,
            mime_type: 'video/mp4',
            video_status: 'FAILED',
        });
        const url = `/courses/${courseId}/lectures/${lecture.id}`;

        try {
            await fs.copyFile(
                path.join(__dirname, 'fixtures/sample.mp4'),
                path.join(process.env.UPLOAD_DIR, filename),
            );
            const result = await admin('POST', url + '/convert');
            assert.equal(result.status, 202, result.json?.message);
            assert.equal(result.json.message, '영상 변환을 시작했습니다.');

            await waitForConversions();
            assert.equal((await lecture.reload()).video_status, 'READY');
            assert.equal((await admin('POST', url + '/playback')).json.format, 'hls');
        } finally {
            await admin('DELETE', url);
        }
    });

    it('변환 중 잘못된 파일로 교체를 요청해도 이전 원본의 변환이 끝난다', async () => {
        // 이전 변환이 끝나기 전에 교체 요청이 도달하도록 변환 폴더 생성을 잠시 보류한다.
        const mkdir = fs.mkdir;
        const pause = Promise.withResolvers();
        fs.mkdir = async (directory, ...options) => {
            if (path.dirname(directory) === hlsRoot) await pause.promise;
            return mkdir(directory, ...options);
        };
        let row, timeout;
        try {
            const form = new FormData();
            const sample = await fs.readFile(path.join(__dirname, 'fixtures/sample.mp4'));
            form.set('title', '영상 교체 실패 검사');
            form.set('video', new Blob([sample]), 'original.mp4');
            const created = await admin('POST', `/courses/${courseId}/lectures`, form);
            assert.equal(created.status, 201);
            row = await Lecture.findByPk(created.json.lecture.id);
            const before = row.video_file;
            const invalid = new FormData();
            invalid.set('video', new Blob(['invalid video']), 'wrong.mp4');
            timeout = setTimeout(pause.resolve, 2500);
            assert.equal(
                (await admin('PATCH', `/courses/${courseId}/lectures/${row.id}`, invalid)).status,
                400,
            );
            pause.resolve();
            await waitForConversions();
            assert.equal((await row.reload()).video_file, before);
            assert.equal(row.video_status, 'READY');
        } finally {
            clearTimeout(timeout);
            pause.resolve();
            fs.mkdir = mkdir;
            await waitForConversions();
            if (row) await admin('DELETE', `/courses/${courseId}/lectures/${row.id}`);
        }
    });

    it('실제 FFmpeg HLS 변환·강의 제목 검색·학생별 권한', async () => {
        const fixture = await fs.readFile(path.join(__dirname, 'fixtures/sample.mp4'));
        const form = new FormData();
        form.set('title', 'HLS 변환 검사');
        form.set('video', new Blob([fixture], { type: 'video/mp4' }), 'sample.mp4');
        const created = await admin('POST', `/courses/${courseId}/lectures`, form);
        assert.equal(created.status, 201);
        lectureId = created.json.lecture.id;
        await waitForConversions();
        const [row] = await Lecture.findAll({ where: { id: lectureId }, raw: true });
        assert.equal(row.video_status, 'READY');
        await admin('POST', `/manager/users/${studentId}/lectures`, { lectureId });
        assert.equal(
            (await student('GET', `/courses/${courseId}/lectures?q=HLS`)).json.lectures.length,
            1,
        );
        const playback = await student(
            'POST',
            `/courses/${courseId}/lectures/${lectureId}/playback`,
        );
        assert.equal(playback.json.format, 'hls');
        // 변환이 끝나면 학생은 원본 MP4를 직접 받을 수 없고 관리자만 받는다.
        const originalUrl = `/courses/${courseId}/lectures/${lectureId}`;
        assert.equal(
            (await student('GET', originalUrl, undefined, { Range: 'bytes=0-31' })).status,
            403,
        );
        assert.equal((await student('GET', originalUrl)).status, 403);
        assert.equal((await student('GET', originalUrl + '?info=1')).status, 200);
        assert.equal(
            (await admin('GET', originalUrl, undefined, { Range: 'bytes=0-31' })).status,
            206,
        );
        mediaUrl = playback.json.playbackUrl.replace(/^\/api/, '');
        const playlist = await student('GET', mediaUrl);
        assert.equal(playlist.status, 200);
        assert.match(playlist.bytes.toString(), /#EXTM3U/);
        assert.equal((await viewer('GET', mediaUrl)).status, 403);
        const segment = playlist.bytes
            .toString()
            .split('\n')
            .find((line) => /^segment-/.test(line));
        let reads = 0;
        const counter = 'audit-hls-query-count';
        sequelize.addHook('beforeQuery', counter, (options) => {
            if (options.type === 'SELECT') reads += 1;
        });
        try {
            assert.equal(
                (await student('GET', mediaUrl.replace('index.m3u8', segment))).status,
                200,
            );
        } finally {
            sequelize.removeHook('beforeQuery', counter);
        }
        assert.equal(reads, 3, '세션 확인, 회원 확인, 강좌·강의·권한 조인을 각 한 번 조회한다.');
        assert.equal(
            (await student('GET', mediaUrl.replace('index.m3u8', 'private.txt'))).status,
            400,
        );
    });

    // this.skip()을 쓰려면 화살표 함수가 아닌 function이어야 한다.
    it('실제 Nginx 내부 파일 제공·직접 URL 차단·회수 후 조각 요청 차단', async function () {
        process.env.PORT = String(server.address().port);
        process.env.NGINX_PORT = String(await freePort());
        try {
            execFileSync(process.execPath, ['scripts/nginx.js', 'start'], {
                env: process.env,
                windowsHide: true,
            });
        } catch (error) {
            // Nginx 프로그램이 없는 환경(NAS, 운영은 Caddy 사용)에서는 이 시험을 할 수 없다.
            // ENOENT(실행 파일 없음)일 때만 건너뛰고, 다른 오류는 그대로 실패로 남긴다.
            if (error.message.includes('ENOENT')) this.skip();
            throw error;
        }
        nginxRunning = true;
        const proxyBase = `http://127.0.0.1:${process.env.NGINX_PORT}`;
        let ready = false;
        for (let i = 0; i < 40; i++) {
            try {
                if ((await fetch(proxyBase + '/health')).ok) {
                    ready = true;
                    break;
                }
            } catch {
                /* 초기 실행 대기 */
            }
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
        assert.ok(ready, 'Nginx 시작');
        const request = client(() => proxyBase);
        await login(request, 'student@mathsite.local');
        const playlist = await request('GET', mediaUrl);
        assert.equal(playlist.status, 200);
        assert.match(playlist.headers.get('server'), /nginx/);
        assert.equal(playlist.headers.get('x-accel-redirect'), null);
        const segment = playlist.bytes
            .toString()
            .split('\n')
            .find((line) => /^segment-/.test(line));
        const segmentUrl = mediaUrl.replace('index.m3u8', segment);
        assert.equal((await request('GET', segmentUrl)).status, 200);
        const [row] = await Lecture.findAll({ where: { id: lectureId }, raw: true });
        assert.equal(
            (await fetch(proxyBase + `/_protected_media/${row.hls_key}/index.m3u8`)).status,
            404,
        );
        await admin('DELETE', `/manager/users/${studentId}/lectures/${lectureId}`);
        assert.equal((await request('GET', segmentUrl)).status, 403);
        assert.equal((await request('GET', mediaUrl)).status, 403);
    });
});
