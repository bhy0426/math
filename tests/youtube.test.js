// 자체 스트리밍을 끈 기본 설정에서 유튜브 강의를 검사한다.
const { describe, it, before, after } = require('mocha');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
require('./database-env');
process.env.STREAMING_ENABLED = 'false';
process.env.UPLOAD_DIR = path.resolve('.local/youtube-test-uploads');
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
process.env.TEST_PASSWORD = crypto.randomBytes(24).toString('hex');
const { sequelize, Lecture } = require('../src/models');
const { parseYoutubeUrl } = require('../src/modules/courses/youtube');
const { resetData } = require('./reset-data');
const { client, loginPath } = require('./http-client');
const app = require('../src/app');

const videoId = 'dQw4w9WgXcQ';

describe('유튜브 링크에서 영상 ID 꺼내기', () => {
    it('자주 쓰는 유튜브 주소를 모두 받는다', () => {
        for (const link of [
            `https://www.youtube.com/watch?v=${videoId}`,
            `https://www.youtube.com/watch?list=abc&v=${videoId}&t=10s`,
            `https://m.youtube.com/watch?v=${videoId}`,
            `https://youtu.be/${videoId}?si=share`,
            `https://www.youtube.com/shorts/${videoId}`,
            `https://www.youtube.com/live/${videoId}`,
            `https://www.youtube.com/embed/${videoId}`,
            `  youtu.be/${videoId}  `,
        ])
            assert.equal(parseYoutubeUrl(link), videoId, link);
    });

    it('빈 값은 링크 없음으로, 다른 주소는 400으로 처리한다', () => {
        for (const empty of [undefined, null, '']) assert.equal(parseYoutubeUrl(empty), null);
        for (const wrong of [
            'https://example.com/watch?v=' + videoId,
            'https://youtube.com.example.com/watch?v=' + videoId,
            'https://www.youtube.com/@channel',
            'https://youtu.be/short',
            `https://youtu.be/${videoId}"onload`,
            'javascript:alert(1)',
            123,
            {},
        ])
            assert.throws(() => parseYoutubeUrl(wrong), { status: 400 }, String(wrong));
    });
});

describe('유튜브 강의 API (자체 스트리밍 꺼짐)', () => {
    let server, admin, student, viewer, url, firstLecture, secondLecture;

    async function login(username) {
        const request = client(() => `http://127.0.0.1:${server.address().port}`);
        const result = await request('POST', loginPath(username), {
            identifier: username,
            password: process.env.TEST_PASSWORD,
        });
        assert.equal(result.status, 200, result.json?.message);
        return request;
    }

    before(async () => {
        const data = await resetData();
        [firstLecture, secondLecture] = data.lectures;
        url = `/courses/${data.courseId}/lectures`;
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        admin = await login('admin');
        student = await login('student');
        viewer = await login('viewer');
    });

    after(async () => {
        if (server) {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        }
        await sequelize.close();
        await fs.rm(path.resolve('.local/youtube-test-uploads'), { recursive: true, force: true });
    });

    it('링크로 강의를 등록·수정·삭제하고 잘못된 링크는 저장하지 않는다', async () => {
        const created = await admin('POST', url, {
            title: '유튜브 강의',
            youtubeUrl: `https://youtu.be/${videoId}`,
        });
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.lecture.youtubeId, videoId);
        assert.equal(created.json.lecture.videoStatus, 'YOUTUBE');
        const path = `${url}/${created.json.lecture.id}`;

        const wrong = { youtubeUrl: 'https://example.com/video' };
        assert.equal((await admin('PATCH', path, wrong)).status, 400);
        assert.equal((await student('PATCH', path, { youtubeUrl: '' })).status, 403);
        await admin('PATCH', path, { title: '제목만 수정' });
        assert.equal((await Lecture.findByPk(created.json.lecture.id)).youtube_id, videoId);

        const cleared = await admin('PATCH', path, { youtubeUrl: '' });
        assert.equal(cleared.json.lecture.youtubeId, null);
        assert.equal((await admin('POST', path + '/playback')).status, 409);
        assert.equal((await admin('DELETE', path)).status, 200);
    });

    it('시청 권한이 있는 학생에게만 유튜브 재생 주소를 보낸다', async () => {
        for (const id of [firstLecture, secondLecture])
            await admin('PATCH', `${url}/${id}`, { youtubeUrl: `https://youtu.be/${videoId}` });

        const allowed = await student('POST', `${url}/${firstLecture}/playback`);
        assert.equal(allowed.status, 200);
        assert.equal(allowed.json.format, 'youtube');
        assert.equal(new URL(allowed.json.playbackUrl).pathname, `/embed/${videoId}`);

        for (const [request, id] of [
            [student, secondLecture],
            [viewer, firstLecture],
        ]) {
            const denied = await request('POST', `${url}/${id}/playback`);
            assert.equal(denied.status, 403);
            assert.equal(JSON.stringify(denied.json).includes(videoId), false);
        }
        const list = (await student('GET', url)).json;
        assert.deepEqual(
            list.lectures.map((lecture) => lecture.id),
            [firstLecture],
        );
        assert.equal('streamingEnabled' in list, false);
        assert.equal((await admin('GET', url)).json.streamingEnabled, false);
    });

    it('꺼져 있으면 업로드·변환·원본 전송을 하지 않고 강의 정보만 응답한다', async () => {
        const upload = { filename: 'a.mp4', size: 10 };
        assert.equal((await admin('POST', url + '/uploads', upload)).status, 404);
        assert.equal((await admin('POST', `${url}/${firstLecture}/convert`)).status, 404);
        const withUpload = { title: '파일 강의', uploadId: crypto.randomUUID() };
        assert.equal((await admin('POST', url, withUpload)).status, 400);

        // 예전에 파일을 올린 강의라도 원본 대신 강의 정보(JSON)만 나간다.
        const detail = await student('GET', `${url}/${firstLecture}`);
        assert.equal(detail.status, 200);
        assert.equal(detail.json.lecture.id, firstLecture);
    });
});
