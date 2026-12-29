const { describe, it, before, after } = require('mocha');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
require('./database-env');

// 개발 DB나 다른 프로젝트 DB를 지우지 않는다.
process.env.TEST_PASSWORD = crypto.randomBytes(24).toString('hex');
process.env.UPLOAD_DIR = path.resolve('.local/test-uploads');
// 이 파일은 변환 전 원본 재생을 검사한다. HLS 변환이 먼저 끝나 학생 원본 요청이 막히지 않도록 FFmpeg를 끈다.
process.env.FFMPEG_PATH = path.resolve('.local/test-no-ffmpeg');
process.env.DB_CONNECTION_LIMIT = '3';
// 조각 업로드를 작은 시험 영상(2428바이트)으로 여러 조각 검사하도록 조각 크기를 줄인다.
process.env.VIDEO_CHUNK_BYTES = '1000';
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const { sequelize, Course, Lecture, ManagementPolicy, User, Role } = require('../src/models');
const managerService = require('../src/modules/manager/service');
const { initializeManagementPolicy } = require('../src/modules/manager/management-policy.service');
const { resetData } = require('./reset-data');
const app = require('../src/app');
let server, base, admin, student, viewer, fixture;
let adminId, studentId, viewerId, courseId, firstLecture, secondLecture;

const { client: httpClient, loginPath } = require('./http-client');
function client() {
    return httpClient(() => base);
}

async function login(request, address, password = process.env.TEST_PASSWORD) {
    const result = await request('POST', loginPath(address), { email: address, password });
    assert.equal(result.status, 200, result.json?.message);
    return result.json.user;
}

describe('학원 사이트 API 통합 테스트', function () {
    before(async () => {
        await resetData();
        fixture = await fs.readFile(path.join(__dirname, 'fixtures/sample.mp4'));
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        base = `http://127.0.0.1:${server.address().port}`;
        admin = client();
        student = client();
        viewer = client();
        adminId = (await login(admin, 'admin@mathsite.local')).id;
        studentId = (await login(student, 'student@mathsite.local')).id;
        viewerId = (await login(viewer, 'viewer@mathsite.local')).id;
        [courseId] = (
            await Course.findAll({ attributes: ['id'], order: [['id', 'ASC']], raw: true })
        ).map((row) => row.id);
        [firstLecture, secondLecture] = (
            await Lecture.findAll({
                where: { course_id: courseId },
                order: [['position', 'ASC']],
                raw: true,
            })
        ).map((row) => row.id);
    });

    after(async () => {
        await require('../src/modules/streaming/video').waitForConversions();
        if (server) {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        }
        await sequelize.close();
        const uploadPath = path.resolve('.local/test-uploads');
        assert.equal(process.env.UPLOAD_DIR, uploadPath);
        await fs.rm(uploadPath, { recursive: true, force: true });
    });

    it('React 화면의 직접 주소·새로고침과 빌드 자산 제공, API 404 분리', async () => {
        for (const url of ['/', '/login', '/courses/1', '/courses/1/lectures/1', '/manager']) {
            const response = await fetch(base + url);
            assert.equal(response.status, 200, url);
            assert.match(response.headers.get('content-type'), /text\/html/);
            const html = await response.text();
            assert.match(html, /<div id="root"><\/div>/);
            const asset = html.match(/src="(\/assets\/[^\"]+\.js)"/)[1];
            assert.equal((await fetch(base + asset)).status, 200);
        }
        const missing = await fetch(base + '/api/does-not-exist');
        assert.equal(missing.status, 404);
        assert.match(missing.headers.get('content-type'), /application\/json/);
        assert.equal((await fetch(base + '/.env')).status, 404);
    });

    it('비로그인 차단, 세션 로그인·로그아웃', async () => {
        const guest = client();
        assert.equal((await guest('GET', '/auth/status')).json.loggedIn, false);
        assert.equal((await guest('GET', '/courses')).status, 401);
        assert.equal(
            (
                await guest('POST', '/auth/login', {
                    email: 'admin@mathsite.local',
                    password: 'wrong',
                })
            ).status,
            401,
        );
        await login(guest, 'student@mathsite.local');
        assert.equal((await guest('GET', '/user')).json.user.role, 'student');
        await guest('POST', '/auth/logout');
        assert.equal((await guest('GET', '/user')).status, 401);
    });

    it('공지·회원 목록의 페이지와 기존 전체 목록 호출을 함께 지원한다', async () => {
        const created = [];
        try {
            for (const title of ['페이지 시험 첫째', '페이지 시험 둘째']) {
                const response = await admin('POST', '/boards', { title, content: '합성 공지' });
                assert.equal(response.status, 201);
                created.push(response.json.board.id);
            }
            const boardUrl = '/boards?q=' + encodeURIComponent('페이지 시험');
            const legacy = await student('GET', boardUrl);
            assert.deepEqual(
                legacy.json.boards.map(({ id }) => id),
                [...created].reverse(),
            );
            assert.equal(legacy.json.boards[0].content, '합성 공지');
            for (const page of [1, 2]) {
                const result = await student('GET', `${boardUrl}&page=${page}&limit=1`);
                assert.equal(result.status, 200);
                assert.deepEqual(
                    result.json.boards.map(({ id }) => id),
                    [created[2 - page]],
                );
                assert.equal(Object.hasOwn(result.json.boards[0], 'content'), false);
                assert.deepEqual(result.json.pagination, {
                    page,
                    limit: 1,
                    count: 1,
                    hasNext: page === 1,
                });
            }
            assert.equal((await student('GET', '/boards?page=0')).status, 400);
            assert.equal((await admin('GET', '/manager/users?limit=101')).status, 400);
            assert.equal((await student('GET', '/manager/users?page=1')).status, 403);
            const users = (await admin('GET', '/manager/users')).json.users;
            const page = (await admin('GET', '/manager/users?page=2&limit=1')).json;
            assert.deepEqual(page.users, users.slice(1, 2));
            assert.equal(page.pagination.hasNext, users.length > 2);
            assert.equal(
                (await admin('GET', '/auth/status')).json.user.nickname,
                users[0].nickname,
            );
            assert.equal((await admin('GET', '/user')).json.user.id, adminId);
        } finally {
            for (const id of created) await admin('DELETE', '/boards/' + id);
        }
    });

    it('강좌 목록 필터, 관리자 CRUD, 학생 수정 차단, MySQL 저장', async () => {
        assert.equal((await viewer('GET', '/courses')).json.courses.length, 0);
        assert.equal((await student('GET', '/courses')).json.courses.length, 1);
        assert.equal(
            (await student('POST', '/courses', { title: '위조', description: '위조' })).status,
            403,
        );
        const created = await admin('POST', '/courses', {
            title: '검증용 강좌',
            description: '별도 테스트 DB',
            teacher: '테스트 강사',
        });
        assert.equal(created.status, 201);
        const number = created.json.course.id;
        for (const body of [{}, { titel: '오타' }])
            assert.equal((await admin('PATCH', '/courses/' + number, body)).status, 400);
        const unchanged = await admin('PATCH', '/courses/' + number, {
            title: '검증용 강좌',
            extra: '기존 호출 호환',
        });
        assert.equal(unchanged.status, 200);
        assert.equal(unchanged.json.course.title, '검증용 강좌');
        assert.equal(
            (await Course.findAll({ where: { id: number }, raw: true }))[0].title,
            '검증용 강좌',
        );
        assert.equal(
            (await admin('PATCH', `/courses/${number}`, { title: '수정된 강좌' })).json.course
                .title,
            '수정된 강좌',
        );
        assert.equal((await student('PATCH', `/courses/${number}`, { title: '위조' })).status, 403);
        assert.equal(
            (await admin('GET', '/courses?q=%27%20OR%201%3D1%20--')).json.courses.length,
            0,
        );
        assert.equal((await admin('DELETE', `/courses/${number}`)).status, 200);
        assert.equal((await admin('GET', `/courses/${number}`)).status, 404);
    });

    it('Courses | 허용된 강의가 있는 학생만 강좌 상세를 조회한다', async () => {
        const url = `/courses/${courseId}`;
        const course = await Course.findByPk(courseId);
        const result = await student('GET', url);

        assert.equal(result.status, 200);
        assert.equal(result.json.course.id, courseId);
        assert.equal(result.json.course.title, course.title);
        assert.equal(result.json.course.description, course.description);
        assert.equal((await viewer('GET', url)).status, 403);
    });

    it('Lectures | 같은 학생에게 허용된 1강만 재생 주소를 반환한다', async () => {
        const url = `/courses/${courseId}/lectures`;
        const allowed = await student('POST', `${url}/${firstLecture}/playback`);
        assert.equal(allowed.status, 200);
        assert.equal(allowed.json.lecture.id, firstLecture);
        assert.equal(allowed.json.format, 'original');
        assert.equal(allowed.json.playbackUrl, `/api${url}/${firstLecture}`);

        const denied = await student('POST', `${url}/${secondLecture}/playback`);
        assert.equal(denied.status, 403);
        assert.equal(denied.json.playbackUrl, undefined);
    });

    it('같은 학생 역할도 영상별 허용·미허용·만료·미게시 여부로 구분', async () => {
        assert.equal(
            (await student('GET', `/courses/${courseId}/lectures`)).json.lectures.length,
            1,
        );
        const info = await student('GET', `/courses/${courseId}/lectures/${firstLecture}?info=1`);
        assert.equal(info.status, 200);
        assert.equal('video_file' in info.json.lecture, false);
        assert.equal(
            (await student('GET', `/courses/${courseId}/lectures/${secondLecture}?info=1`)).status,
            403,
        );
        assert.equal(
            (await viewer('GET', `/courses/${courseId}/lectures/${firstLecture}`)).status,
            403,
        );
        await admin('POST', `/manager/users/${studentId}/lectures`, {
            lectureId: secondLecture,
            startsAt: '2020-01-01T00:00:00Z',
            expiresAt: '2020-02-01T00:00:00Z',
        });
        assert.equal(
            (await student('POST', `/courses/${courseId}/lectures/${secondLecture}/playback`))
                .status,
            403,
        );
        await admin('PATCH', `/courses/${courseId}/lectures/${firstLecture}`, {
            isPublished: false,
        });
        assert.equal(
            (await student('GET', `/courses/${courseId}/lectures/${firstLecture}`)).status,
            403,
        );
        await admin('PATCH', `/courses/${courseId}/lectures/${firstLecture}`, {
            isPublished: true,
        });
        await admin('PATCH', `/courses/${courseId}/status`, { isPublished: false });
        assert.equal((await student('GET', `/courses/${courseId}`)).status, 403);
        await admin('PATCH', `/courses/${courseId}/status`, { isPublished: true });
    });

    it('실제 영상 업로드·부분 재생·권한 부여와 회수·다른 강좌 ID 차단', async () => {
        const form = new FormData();
        form.set('title', '업로드 검증 영상');
        form.set('video', new Blob([fixture], { type: 'video/mp4' }), 'sample.mp4');
        const result = await admin('POST', `/courses/${courseId}/lectures`, form);
        assert.equal(result.status, 201, result.json?.message);
        const lectureId = result.json.lecture.id;
        const url = `/courses/${courseId}/lectures/${lectureId}`;
        assert.equal((await student('POST', url + '/playback')).status, 403);
        const grant = await admin('POST', `/manager/users/${studentId}/lectures`, { lectureId });
        assert.equal(grant.status, 201);
        assert.equal((await student('POST', url + '/playback')).status, 200);
        const range = await student('GET', url, undefined, { Range: 'bytes=0-99' });
        assert.equal(range.status, 206);
        assert.equal(range.headers.get('content-range'), `bytes 0-99/${fixture.length}`);
        assert.deepEqual(range.bytes, fixture.subarray(0, 100));
        const suffix = await student('GET', url, undefined, { Range: 'bytes=-40' });
        assert.deepEqual(suffix.bytes, fixture.subarray(-40));
        assert.equal(
            (await student('GET', url, undefined, { Range: 'bytes=999999-' })).status,
            416,
        );
        assert.equal((await admin('PATCH', url, { title: '제목 변경' })).status, 200);
        assert.equal((await admin('PATCH', url, { description: '' })).status, 200);
        const other = await admin('POST', '/courses', {
            title: '다른 강좌',
            description: '범위 확인',
        });
        assert.equal(
            (await admin('GET', `/courses/${other.json.course.id}/lectures/${lectureId}`)).status,
            404,
        );
        await admin('DELETE', `/courses/${other.json.course.id}`);
        await admin('DELETE', `/manager/users/${studentId}/lectures/${lectureId}`);
        assert.equal((await student('GET', url)).status, 403);
        const [stored] = await Lecture.findAll({ where: { id: lectureId }, raw: true });
        assert.equal((await admin('DELETE', url)).status, 200);
        await assert.rejects(fs.stat(path.join(process.env.UPLOAD_DIR, stored.video_file)), {
            code: 'ENOENT',
        });
    });

    it('조각 업로드: 순서·크기 검사, 완성 후 강의 등록, 취소와 오래된 조각 정리', async () => {
        const uploads = `/courses/${courseId}/lectures/uploads`;
        assert.equal((await student('POST', uploads, { filename: 'a.mp4', size: 10 })).status, 403);
        assert.equal((await admin('POST', uploads, { filename: 'a.avi', size: 10 })).status, 400);
        const tooBig = await admin('POST', uploads, { filename: 'a.mp4', size: 5 * 1024 ** 3 + 1 });
        assert.equal(tooBig.status, 413);

        const started = await admin('POST', uploads, { filename: 'Big.MP4', size: fixture.length });
        assert.equal(started.status, 201, started.json?.message);
        const { uploadId, chunkSize, chunkCount } = started.json;
        assert.equal(chunkSize, 1000);
        assert.equal(chunkCount, 3);
        const piece = (index) => fixture.subarray(index * chunkSize, (index + 1) * chunkSize);
        const send = (index, bytes = piece(index)) =>
            admin('PUT', `${uploads}/${uploadId}/chunks/${index}`, bytes);

        assert.equal((await send(1)).status, 409); // 0번보다 1번을 먼저 보냄
        assert.equal((await send(0, Buffer.concat([piece(0), Buffer.from('x')]))).status, 413);
        assert.equal((await send(0)).status, 200);
        assert.equal((await send(0)).status, 200); // 같은 조각 재전송은 허용
        assert.equal((await send(3)).status, 400); // 없는 조각 번호
        assert.equal(
            (await student('PUT', `${uploads}/${uploadId}/chunks/1`, piece(1))).status,
            403,
        );
        const early = await admin('POST', `/courses/${courseId}/lectures`, {
            title: '아직 덜 올라간 영상',
            uploadId,
        });
        assert.equal(early.status, 409);

        assert.equal((await send(1)).status, 200);
        const last = await send(2);
        assert.equal(last.status, 200);
        assert.deepEqual(last.json, {
            received: fixture.length,
            size: fixture.length,
            complete: true,
        });
        const created = await admin('POST', `/courses/${courseId}/lectures`, {
            title: '조각 업로드 영상',
            uploadId,
        });
        assert.equal(created.status, 201, created.json?.message);
        const url = `/courses/${courseId}/lectures/${created.json.lecture.id}`;
        assert.deepEqual((await admin('GET', url)).bytes, fixture);
        const reused = await admin('POST', `/courses/${courseId}/lectures`, {
            title: '같은 업로드 재사용',
            uploadId,
        });
        assert.equal(reused.status, 404);

        // 수정 화면의 영상 교체도 uploadId로 처리한다.
        const replace = await admin('POST', uploads, { filename: 'new.mp4', size: fixture.length });
        for (let index = 0; index < 3; index += 1) {
            const bytes = fixture.subarray(index * 1000, (index + 1) * 1000);
            const chunkUrl = `${uploads}/${replace.json.uploadId}/chunks/${index}`;
            assert.equal((await admin('PUT', chunkUrl, bytes)).status, 200);
        }
        const [before] = await Lecture.findAll({
            where: { id: created.json.lecture.id },
            raw: true,
        });
        const edited = await admin('PATCH', url, { uploadId: replace.json.uploadId });
        assert.equal(edited.status, 200, edited.json?.message);
        const [after] = await Lecture.findAll({
            where: { id: created.json.lecture.id },
            raw: true,
        });
        assert.notEqual(after.video_file, before.video_file);
        await assert.rejects(fs.stat(path.join(process.env.UPLOAD_DIR, before.video_file)), {
            code: 'ENOENT',
        });

        const cancelled = await admin('POST', uploads, { filename: 'c.webm', size: 10 });
        const cancelUrl = `${uploads}/${cancelled.json.uploadId}`;
        assert.equal((await admin('DELETE', cancelUrl)).status, 200);
        assert.equal((await admin('PUT', cancelUrl + '/chunks/0', Buffer.alloc(10))).status, 404);

        const stale = await admin('POST', uploads, { filename: 'old.mp4', size: 10 });
        const dayAgo = new Date(Date.now() - 25 * 60 * 60 * 1000);
        for (const extension of ['.json', '.part']) {
            const file = path.join(
                process.env.UPLOAD_DIR,
                'chunks',
                stale.json.uploadId + extension,
            );
            await fs.utimes(file, dayAgo, dayAgo);
        }
        await require('../src/modules/streaming/chunk-upload').removeStaleUploads();
        const staleUrl = `${uploads}/${stale.json.uploadId}/chunks/0`;
        assert.equal((await admin('PUT', staleUrl, Buffer.alloc(10))).status, 404);

        assert.equal((await admin('DELETE', url)).status, 200);
    });

    it('학생 업로드·권한 자체 부여 차단과 위장 파일 검증', async () => {
        assert.equal(
            (await student('POST', `/courses/${courseId}/lectures`, { title: '불가' })).status,
            403,
        );
        assert.equal(
            (
                await student('POST', `/manager/users/${studentId}/lectures`, {
                    lectureId: secondLecture,
                })
            ).status,
            403,
        );
        const form = new FormData();
        form.set('title', '위장 파일');
        form.set('video', new Blob(['not a video'], { type: 'video/mp4' }), 'fake.mp4');
        assert.equal((await admin('POST', `/courses/${courseId}/lectures`, form)).status, 400);
        assert.equal((await admin('GET', '/lectures/1')).status, 404);
    });

    it('공지 관리자 CRUD·고정, 학생 작성·수정·삭제 거절', async () => {
        assert.equal(
            (await student('POST', '/boards', { title: '불가', content: '불가' })).status,
            403,
        );
        const created = await admin('POST', '/boards', { title: '시험 공지', content: '내용' });
        const boardId = created.json.board.id;
        assert.equal((await student('GET', `/boards/${boardId}`)).status, 200);
        assert.equal((await student('PATCH', `/boards/${boardId}`, { title: '불가' })).status, 403);
        assert.equal(
            (await admin('PATCH', `/boards/${boardId}`, { title: '수정 공지' })).json.board.title,
            '수정 공지',
        );
        assert.equal(
            (await admin('PATCH', `/boards/${boardId}/pin`, { isPinned: true })).json.board
                .is_pinned,
            true,
        );
        assert.equal((await student('DELETE', `/boards/${boardId}`)).status, 403);
        assert.equal((await admin('DELETE', `/boards/${boardId}`)).status, 200);
    });

    it('강좌·강의·Q&A의 페이지 응답이 기존 목록과 권한 규칙을 유지한다', async () => {
        for (const url of ['/courses', '/courses/' + courseId + '/lectures', '/info/qna']) {
            const key = url.endsWith('/lectures')
                ? 'lectures'
                : url.endsWith('/qna')
                  ? 'questions'
                  : 'courses';
            const full = (await student('GET', url)).json[key];
            const page = await student('GET', url + '?page=1&limit=1');
            assert.equal(page.status, 200);
            assert.deepEqual(
                page.json[key].map((item) => item.id),
                full.slice(0, 1).map((item) => item.id),
            );
            assert.equal(page.json.pagination.hasNext, full.length > 1);
            if (key === 'courses' && full.length)
                assert.equal(page.json.courses[0].description, full[0].description);
        }
    });

    it('같은 질문에 답변을 동시에 등록하면 하나만 성공하고 최초 저장값을 유지한다', async () => {
        const created = await student('POST', '/info/qna', { title: '동시 답변', content: '시험' });
        assert.equal(created.status, 201);
        const path = '/info/qna/' + created.json.question.id;
        try {
            const otherAdminSession = client();
            await login(otherAdminSession, 'admin@mathsite.local');
            const results = await Promise.all([
                admin('POST', path + '/answer', { answer: '첫 응답' }),
                otherAdminSession('POST', path + '/answer', { answer: '둘째 응답' }),
            ]);
            assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
            const winningAnswer = results.find((result) => result.status === 201).json.question
                .answer;
            assert.equal((await student('GET', path)).json.question.answer, winningAnswer);
        } finally {
            await admin('DELETE', path);
        }
    });

    it('Q&A 비공개, 작성자 수정, 관리자 답변 등록·수정·삭제', async () => {
        const created = await student('POST', '/info/qna', {
            title: '비공개 질문',
            content: '질문 내용',
        });
        const questionId = created.json.question.id;
        assert.equal((await viewer('GET', `/info/qna/${questionId}`)).status, 403);
        assert.equal(
            (await viewer('GET', '/info/qna')).json.questions.some((row) => row.id === questionId),
            false,
        );
        assert.equal(
            (await viewer('PATCH', `/info/qna/${questionId}`, { title: '불가' })).status,
            403,
        );
        assert.equal(
            (await student('PATCH', `/info/qna/${questionId}`, { title: '질문 수정' })).status,
            200,
        );
        assert.equal(
            (await student('POST', `/info/qna/${questionId}/answer`, { answer: '불가' })).status,
            403,
        );
        assert.equal(
            (await admin('POST', `/info/qna/${questionId}/answer`, { answer: '원장 답변' })).status,
            201,
        );
        assert.equal(
            (await student('GET', `/info/qna/${questionId}`)).json.question.answer,
            '원장 답변',
        );
        // 답변이 이미 있으면 다시 등록할 수 없다.
        assert.equal(
            (await admin('POST', `/info/qna/${questionId}/answer`, { answer: '두 번째' })).status,
            409,
        );
        const edited = await admin('PATCH', `/info/qna/${questionId}/answer`, {
            answer: '수정 답변',
        });
        assert.equal(edited.status, 200);
        assert.equal(edited.json.message, '답변 수정 완료');
        assert.equal(edited.json.question.answer, '수정 답변');
        const removed = await admin('DELETE', `/info/qna/${questionId}/answer`);
        assert.equal(removed.status, 200);
        assert.deepEqual(removed.json, { message: '답변 삭제 완료' });
        // 답변이 없으면 수정·삭제할 수 없다.
        assert.equal(
            (await admin('PATCH', `/info/qna/${questionId}/answer`, { answer: '없음' })).status,
            404,
        );
        assert.equal((await admin('DELETE', `/info/qna/${questionId}/answer`)).status, 404);
        assert.equal((await student('DELETE', `/info/qna/${questionId}`)).status, 200);
    });

    it('같은 회원 상태·역할을 다시 저장해도 학생 로그인은 유지된다', async () => {
        const profile = (await viewer('GET', '/user')).json.user;
        assert.equal(
            (await admin('PATCH', `/manager/users/${viewerId}/status`, { status: profile.status }))
                .status,
            200,
        );
        assert.equal(
            (await admin('PATCH', `/manager/users/${viewerId}/role`, { roleId: profile.roleId }))
                .status,
            200,
        );
        assert.equal((await viewer('GET', '/user')).status, 200);
    });

    it('개별 시청 권한도 활성 학생에게만 부여하고 정지 상태에서 기존 권한을 회수할 수 있다', async () => {
        const item = await Lecture.create({
            course_id: courseId,
            title: '개별 시청 권한 검사',
            description: '',
        });
        const body = { lectureId: item.id };
        const access = `/manager/users/${viewerId}/lectures`;
        const status = `/manager/users/${viewerId}/status`;
        try {
            assert.equal(
                (await admin('POST', `/manager/users/${adminId}/lectures`, body)).status,
                409,
            );
            await admin('PATCH', status, { status: 'pending' });
            assert.equal((await admin('POST', access, body)).status, 409);
            assert.ok(
                !(await admin('GET', access)).json.access.some((row) => row.lecture_id === item.id),
            );
            await admin('PATCH', status, { status: 'active' });
            assert.equal((await admin('POST', access, body)).status, 201);
            await admin('PATCH', status, { status: 'suspended' });
            assert.equal((await admin('POST', access, body)).status, 409);
            assert.equal((await admin('DELETE', access + '/' + item.id)).status, 200);
        } finally {
            await admin('PATCH', status, { status: 'active' });
            await login(viewer, 'viewer@mathsite.local');
            await item.destroy();
        }
    });

    it('정지·역할 변경은 기존 세션에도 반영, 마지막 관리자 보호', async () => {
        await admin('PATCH', `/manager/users/${viewerId}/status`, { status: 'suspended' });
        assert.equal((await viewer('GET', '/user')).status, 401);
        await admin('PATCH', `/manager/users/${viewerId}/status`, { status: 'active' });
        await login(viewer, 'viewer@mathsite.local');
        const roles = (await admin('GET', '/manager')).json.roles;
        const studentRole = roles.find((role) => role.code === 'student');
        assert.equal((await admin('DELETE', `/manager/users/${adminId}`)).status, 409);
        assert.equal(
            (await admin('PATCH', `/manager/users/${adminId}/status`, { status: 'suspended' }))
                .status,
            409,
        );
        assert.equal(
            (await admin('PATCH', `/manager/users/${adminId}/role`, { roleId: studentRole.id }))
                .status,
            409,
        );
        const created = await admin('POST', '/manager', { code: 'assistant', name: '보조 학생' });
        assert.equal(created.status, 201);
        const roleId = created.json.roleId;
        assert.equal((await admin('PATCH', '/manager', { roleId, name: '보조 역할' })).status, 200);
        assert.equal(
            (await admin('PATCH', `/manager/users/${viewerId}/role`, { roleId })).status,
            200,
        );
        assert.equal((await viewer('GET', '/user')).status, 401);
        assert.equal((await admin('DELETE', '/manager', { roleId })).status, 409);
        await admin('PATCH', `/manager/users/${viewerId}/role`, { roleId: studentRole.id });
        assert.equal((await admin('DELETE', '/manager', { roleId })).status, 200);
        await login(viewer, 'viewer@mathsite.local');
    });

    it('마스터는 다른 관리자도 삭제·정지·승인 해제·권한 하향할 수 없다', async () => {
        const managerRole = await Role.findOne({ where: { code: 'admin' } });
        const studentRole = await Role.findOne({ where: { code: 'student' } });
        const master = await User.create({
            nickname: '테스트 마스터',
            username: 'master_test',
            password_hash: (await User.findByPk(adminId)).password_hash,
            role_id: managerRole.id,
            status: 'active',
        });
        try {
            await assert.rejects(initializeManagementPolicy(String(studentId)), { status: 400 });
            await initializeManagementPolicy(String(master.id));
            await initializeManagementPolicy(String(master.id));
            await initializeManagementPolicy('');
            await assert.rejects(initializeManagementPolicy(String(adminId)), { status: 409 });
            const policy = await ManagementPolicy.findByPk(1);
            assert.equal(policy.master_user_id, master.id);

            // 회원 관리 목록과 상세에서는 마스터만 역할 이름이 '마스터'로 나온다.
            const { users } = (await admin('GET', '/manager/users?limit=100')).json;
            const listed = users.find((user) => user.id === master.id);
            assert.equal(listed.isMaster, true);
            assert.equal(listed.roleName, '마스터');
            assert.equal(listed.roleId, managerRole.id);
            const other = users.find((user) => user.id === adminId);
            assert.equal(other.isMaster, false);
            assert.equal(other.roleName, managerRole.name);
            const detail = await admin('GET', '/manager/users/' + master.id);
            assert.equal(detail.json.user.roleName, '마스터');

            for (const [method, path, body] of [
                ['DELETE', '/manager/users/' + master.id, undefined],
                ['PATCH', '/manager/users/' + master.id + '/status', { status: 'suspended' }],
                ['PATCH', '/manager/users/' + master.id + '/status', { status: 'pending' }],
                ['PATCH', '/manager/users/' + master.id + '/role', { roleId: studentRole.id }],
            ]) {
                const blocked = await admin(method, path, body);
                assert.equal(blocked.status, 409);
                assert.match(blocked.json.message, /마스터/);
            }
            await assert.rejects(User.destroy({ where: { id: master.id } }), {
                name: 'SequelizeForeignKeyConstraintError',
            });
            await master.reload();
            assert.equal(master.status, 'active');
            assert.equal(master.role_id, managerRole.id);
        } finally {
            await ManagementPolicy.update({ master_user_id: null }, { where: { id: 1 } });
            await master.destroy();
        }
    });

    it('관리자 두 명의 동시 정지에서 마지막 활성 관리자가 유지된다', async () => {
        const original = await User.findByPk(adminId);
        const backup = await User.create({
            nickname: '테스트 관리자',
            username: 'backup_admin',
            password_hash: original.password_hash,
            role_id: original.role_id,
            status: 'active',
        });
        try {
            const requests = await Promise.allSettled([
                managerService.changeStatus(original.id, { status: 'suspended' }),
                managerService.changeStatus(backup.id, { status: 'suspended' }),
            ]);
            assert.deepEqual(
                requests
                    .map((result) => (result.status === 'fulfilled' ? 200 : result.reason.status))
                    .sort(),
                [200, 409],
            );
            assert.equal(
                await User.count({
                    where: { id: [original.id, backup.id], status: 'active' },
                }),
                1,
            );
        } finally {
            await User.update(
                { status: 'active', session_version: original.session_version },
                { where: { id: original.id } },
            );
            await backup.destroy();
        }
    });

    it('로그인 가능한 수단이 없는 관리자는 마지막 관리자 보호 조건을 충족하지 않는다', async () => {
        const original = await User.findByPk(adminId);
        const unavailable = await User.create({
            nickname: '로그인 수단 없는 관리자',
            username: 'inactive_credentials',
            password_hash: 'unused-test-hash',
            password_login_enabled: true,
            role_id: original.role_id,
            status: 'active',
        });
        try {
            await assert.rejects(initializeManagementPolicy(String(unavailable.id)), {
                status: 400,
            });
            const response = await admin('PATCH', '/manager/users/' + adminId + '/status', {
                status: 'suspended',
            });
            assert.equal(response.status, 409);
            assert.equal((await original.reload()).status, 'active');
        } finally {
            await unavailable.destroy();
        }
    });

    it('관계없는 회원 행이 잠겨 있어도 다른 학생의 상태를 수정할 수 있다', async () => {
        const student = await User.findByPk(studentId);
        const transaction = await sequelize.transaction();
        try {
            await User.findByPk(viewerId, { transaction, lock: transaction.LOCK.UPDATE });
            const result = await admin('PATCH', '/manager/users/' + studentId + '/status', {
                status: 'suspended',
            });
            assert.equal(result.status, 200);
        } finally {
            await transaction.rollback();
            await User.update(
                { status: student.status, session_version: student.session_version },
                { where: { id: studentId } },
            );
        }
    });

    it('다른 출처 변경 요청과 잘못된 입력을 거절', async () => {
        assert.equal(
            (
                await admin(
                    'POST',
                    '/boards',
                    { title: '불가', content: '불가' },
                    { Origin: 'https://example.invalid' },
                )
            ).status,
            403,
        );
        assert.equal((await admin('POST', '/courses', {})).status, 400);
        assert.equal((await admin('GET', '/courses/not-a-number')).status, 400);
    });
});
