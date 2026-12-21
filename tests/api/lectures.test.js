// 강의(영상) API: /api/courses/:courseId/lectures
const assert = require('node:assert/strict');
const { describe, it, before } = require('mocha');
const { client, classroomFixture, fixture } = require('./context');
const { Lecture } = require('../../src/models');
const { waitForConversions } = require('../../src/modules/streaming/video');

describe('Lectures API (/api/courses/:courseId/lectures)', () => {
    let admin, student, viewer, courseId, firstLecture, secondLecture, video, url;
    before(async () => {
        const classroom = await classroomFixture();
        ({ admin, student, viewer, courseId } = classroom);
        [firstLecture, secondLecture] = classroom.lectures;
        url = `/courses/${courseId}/lectures`;
        video = await fixture('sample.mp4');
    });

    it('GET /lectures — 학생은 시청 권한이 있는 강의만, 관리자는 전체를 본다', async () => {
        assert.equal((await client()('GET', url)).status, 401);
        assert.deepEqual(
            (await student('GET', url)).json.lectures.map((lecture) => lecture.id),
            [firstLecture],
        );
        assert.equal((await admin('GET', url)).json.lectures.length, 2);
    });

    it('GET /lectures — %와 _를 제목의 문자로 검색하고 학생 권한도 유지한다', async () => {
        const created = await admin('POST', url, { title: '100%_복습' });
        const id = created.json.lecture.id;
        try {
            for (const q of ['%25', '_']) {
                const path = `${url}?q=${q}`;
                const result = await admin('GET', path);
                assert.deepEqual(
                    result.json.lectures.map((item) => item.id),
                    [id],
                );
                assert.deepEqual((await student('GET', path)).json.lectures, []);
            }
        } finally {
            await admin('DELETE', `${url}/${id}`);
        }
    });

    it('[core] POST /lectures/:lectureId/playback — 같은 학생에게 허용된 1강만 재생 주소를 반환한다', async () => {
        const allowed = await student('POST', `${url}/${firstLecture}/playback`);
        assert.equal(allowed.status, 200);
        assert.equal(allowed.json.lecture.id, firstLecture);
        assert.equal(allowed.json.format, 'original');
        assert.equal(allowed.json.playbackUrl, `/api${url}/${firstLecture}`);

        const denied = await student('POST', `${url}/${secondLecture}/playback`);
        assert.equal(denied.status, 403);
        assert.equal(denied.json.playbackUrl, undefined);
    });

    it('GET /lectures/:lectureId — 강의 정보(?info=1)와 영상 원본(Range 부분 전송)', async () => {
        const info = await student('GET', `${url}/${firstLecture}?info=1`);
        assert.equal(info.status, 200);
        assert.equal(info.json.lecture.id, firstLecture);
        for (const field of ['video_file', 'mime_type', 'hls_key', 'video_status'])
            assert.equal(field in info.json.lecture, false);
        assert.equal(info.json.lecture.videoStatus, 'ORIGINAL');

        const whole = await student('GET', `${url}/${firstLecture}`);
        assert.equal(whole.status, 200);
        assert.deepEqual(whole.bytes, video);
        const range = await student('GET', `${url}/${firstLecture}`, undefined, {
            Range: 'bytes=0-99',
        });
        assert.equal(range.status, 206);
        assert.equal(range.headers.get('content-range'), `bytes 0-99/${video.length}`);
        assert.deepEqual(range.bytes, video.subarray(0, 100));
        assert.equal((await viewer('GET', `${url}/${firstLecture}`)).status, 403);
    });

    it('POST /lectures — 관리자가 영상 파일과 함께 강의를 등록한다', async () => {
        const form = new FormData();
        form.set('title', '3강 — 일차방정식');
        form.set('video', new Blob([video], { type: 'video/mp4' }), 'sample.mp4');
        const created = await admin('POST', url, form);
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.lecture.title, '3강 — 일차방정식');
        assert.equal((await student('POST', url, { title: '불가' })).status, 403);

        const fake = new FormData();
        fake.set('title', '위장 파일');
        fake.set('video', new Blob(['not a video'], { type: 'video/mp4' }), 'fake.mp4');
        assert.equal((await admin('POST', url, fake)).status, 400);
        await waitForConversions();
        await admin('DELETE', `${url}/${created.json.lecture.id}`);
    });

    it('POST /uploads + PUT /uploads/:uploadId/chunks/:index — 큰 영상을 조각으로 올려 등록', async () => {
        const uploads = `${url}/uploads`;
        assert.equal((await student('POST', uploads, { filename: 'a.mp4', size: 10 })).status, 403);
        assert.equal((await admin('POST', uploads, { filename: 'a.avi', size: 10 })).status, 400);

        const started = await admin('POST', uploads, { filename: 'big.mp4', size: video.length });
        assert.equal(started.status, 201, started.json?.message);
        const { uploadId, chunkSize, chunkCount } = started.json;
        assert.equal(chunkCount, Math.ceil(video.length / chunkSize));
        let last;
        for (let index = 0; index < chunkCount; index += 1) {
            const bytes = video.subarray(index * chunkSize, (index + 1) * chunkSize);
            last = await admin('PUT', `${uploads}/${uploadId}/chunks/${index}`, bytes);
            assert.equal(last.status, 200, last.json?.message);
        }
        assert.equal(last.json.complete, true);
        assert.equal(
            (await admin('PUT', `${uploads}/${uploadId}/chunks/${chunkCount}`, Buffer.alloc(1)))
                .status,
            400,
        );

        const created = await admin('POST', url, { title: '조각 업로드 강의', uploadId });
        assert.equal(created.status, 201, created.json?.message);
        assert.deepEqual((await admin('GET', `${url}/${created.json.lecture.id}`)).bytes, video);
        await waitForConversions();
        await admin('DELETE', `${url}/${created.json.lecture.id}`);
    });

    it('조각 업로드 — 다른 강좌의 조각·취소·등록·수정을 막고 원래 강좌에서 이어받는다', async () => {
        const course = await admin('POST', '/courses', {
            title: '추가 강좌',
            description: '경로 확인',
        });
        const path = `/courses/${course.json.course.id}`;
        const target = `${path}/lectures`;
        const started = await admin('POST', `${target}/uploads`, {
            filename: 'sample.mp4',
            size: video.length,
        });
        const { uploadId, chunkSize } = started.json;
        const foreign = `${url}/uploads/${uploadId}`;
        const original = `${target}/uploads/${uploadId}`;
        try {
            const first = video.subarray(0, chunkSize);
            assert.equal((await admin('PUT', `${foreign}/chunks/0`, first)).status, 404);
            assert.equal((await admin('DELETE', foreign)).status, 404);
            for (let offset = 0; offset < video.length; offset += chunkSize) {
                const bytes = video.subarray(offset, offset + chunkSize);
                const chunk = await admin('PUT', `${original}/chunks/${offset / chunkSize}`, bytes);
                assert.equal(chunk.status, 200, chunk.json?.message);
            }
            const body = { title: '경로 확인', uploadId };
            assert.equal((await admin('POST', url, body)).status, 404);
            assert.equal((await admin('PATCH', `${url}/${secondLecture}`, body)).status, 404);
            const created = await admin('POST', target, body);
            assert.equal(created.status, 201, created.json?.message);
            const result = await admin('GET', `${target}/${created.json.lecture.id}`);
            assert.deepEqual(result.bytes, video);
        } finally {
            await waitForConversions();
            await admin('DELETE', path);
        }
    });

    it('DELETE /uploads/:uploadId — 올리던 조각 업로드 취소', async () => {
        const uploads = `${url}/uploads`;
        const started = await admin('POST', uploads, { filename: 'cancel.mp4', size: 10 });
        const target = `${uploads}/${started.json.uploadId}`;
        assert.equal((await student('DELETE', target)).status, 403);
        assert.equal((await admin('DELETE', target)).status, 200);
        assert.equal((await admin('PUT', target + '/chunks/0', Buffer.alloc(10))).status, 404);
    });

    it('PATCH /lectures/:lectureId — 빈 요청·오타만 있는 요청은 400이고 원래 제목을 유지한다', async () => {
        const path = `${url}/${firstLecture}`;
        const original = await Lecture.findByPk(firstLecture);
        assert.equal((await admin('PATCH', path, {})).status, 400);
        assert.equal((await admin('PATCH', path, { titl: '오타' })).status, 400);
        assert.equal((await Lecture.findByPk(firstLecture)).title, original.title);
    });

    it('PATCH /lectures/:lectureId — 제목 수정과 비공개 전환', async () => {
        const edited = await admin('PATCH', `${url}/${firstLecture}`, { title: '1강 — 수정됨' });
        assert.equal(edited.status, 200, edited.json?.message);
        assert.equal(edited.json.lecture.title, '1강 — 수정됨');
        assert.equal(
            (await student('PATCH', `${url}/${firstLecture}`, { title: 'x' })).status,
            403,
        );

        await admin('PATCH', `${url}/${firstLecture}`, { isPublished: false });
        assert.equal((await student('GET', `${url}/${firstLecture}?info=1`)).status, 403);
        await admin('PATCH', `${url}/${firstLecture}`, { isPublished: true });
        assert.equal((await student('GET', `${url}/${firstLecture}?info=1`)).status, 200);
    });

    it('POST /lectures/:lectureId/convert + GET /hls/:key/:asset — HLS 변환 후 스트리밍 재생', async () => {
        assert.equal((await student('POST', `${url}/${firstLecture}/convert`)).status, 403);
        const started = await admin('POST', `${url}/${firstLecture}/convert`);
        assert.equal(started.status, 202, started.json?.message);
        await waitForConversions();

        const playback = await student('POST', `${url}/${firstLecture}/playback`);
        assert.equal(playback.status, 200);
        assert.equal(playback.json.format, 'hls');
        const playlist = await student('GET', playback.json.playbackUrl.replace(/^\/api/, ''));
        assert.equal(playlist.status, 200);
        assert.match(playlist.bytes.toString(), /#EXTM3U/);
        const key = (await Lecture.findByPk(firstLecture)).hls_key;
        assert.equal(
            (await viewer('GET', `${url}/${firstLecture}/hls/${key}/index.m3u8`)).status,
            403,
        );
        assert.equal(
            (await student('GET', `${url}/${firstLecture}/hls/wrong-key/index.m3u8`)).status,
            404,
        );
        // 이후 실행되는 원본 재생 테스트가 같은 1강을 쓸 수 있도록 상태를 복구한다.
        await Lecture.update(
            { video_status: 'ORIGINAL', hls_key: null },
            { where: { id: firstLecture } },
        );
    });

    it('POST /lectures/:lectureId/playback — 유튜브 링크가 있으면 먼저 쓰고, 지우면 올린 영상으로 돌아온다', async () => {
        const path = `${url}/${firstLecture}`;
        const link = { youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ' };
        assert.equal((await admin('PATCH', path, link)).status, 200);
        assert.equal((await student('POST', path + '/playback')).json.format, 'youtube');
        assert.equal((await admin('PATCH', path, { youtubeUrl: '' })).status, 200);
        assert.equal((await student('POST', path + '/playback')).json.format, 'original');
        assert.deepEqual((await student('GET', path)).bytes, video);
    });

    it('DELETE /lectures/:lectureId — 강의 삭제', async () => {
        const target = await Lecture.create({
            course_id: courseId,
            title: '삭제할 강의',
            description: '삭제 테스트',
            position: 3,
        });
        const path = `${url}/${target.id}`;
        assert.equal((await student('DELETE', path)).status, 403);
        assert.equal((await admin('DELETE', path)).status, 200);
        assert.equal((await admin('GET', path + '?info=1')).status, 404);
    });
});
