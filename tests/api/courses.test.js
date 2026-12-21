// 강좌 API: /api/courses
const assert = require('node:assert/strict');
const { describe, it, before, afterEach } = require('mocha');
const { Op } = require('sequelize');
const { client, classroomFixture } = require('./context');
const { Course } = require('../../src/models');

describe('Courses API (/api/courses)', () => {
    const courseData = {
        title: '고등 수학 심화반',
        description: '테스트로 만든 강좌',
        teacher: '테스트 강사',
    };
    let admin, student, viewer, sampleCourseId;
    before(async () => {
        ({ admin, student, viewer, courseId: sampleCourseId } = await classroomFixture());
    });

    afterEach(async () => {
        await Course.destroy({ where: { id: { [Op.ne]: sampleCourseId } } });
    });

    it('GET /courses — 비로그인 401, 학생은 시청 권한이 있는 강좌만 본다', async () => {
        assert.equal((await client()('GET', '/courses')).status, 401);
        assert.deepEqual(
            (await student('GET', '/courses')).json.courses.map((course) => course.id),
            [sampleCourseId],
        );
        assert.equal((await viewer('GET', '/courses')).json.courses.length, 0);
        assert.equal((await admin('GET', '/courses')).json.courses.length, 1);
        // 검색어에 SQL 문법을 넣어도 조건이 깨지지 않는다.
        assert.equal(
            (await admin('GET', '/courses?q=%27%20OR%201%3D1%20--')).json.courses.length,
            0,
        );
    });

    it('GET /courses — %와 _는 제목에 실제로 들어 있는 경우만 찾는다', async () => {
        const course = await Course.create({ ...courseData, title: '100%_기초반' });
        for (const q of ['%25', '_']) {
            const result = await admin('GET', `/courses?q=${q}`);
            assert.deepEqual(
                result.json.courses.map((item) => item.id),
                [course.id],
            );
        }
    });

    it('GET /courses?page= — 삭제·검색·권한을 반영한 전체 개수를 total로 보낸다', async () => {
        const removed = await Course.create(courseData);
        await Course.bulkCreate([courseData, courseData]);
        await admin('DELETE', `/courses/${removed.id}`);

        const second = (await admin('GET', '/courses?page=2&limit=2')).json;
        assert.equal(second.courses.length, 1);
        assert.equal(second.pagination.total, 3);
        const found = (await admin('GET', '/courses?page=1&q=' + encodeURIComponent('심화'))).json;
        assert.equal(found.pagination.total, 2);
        assert.equal((await student('GET', '/courses?page=1')).json.pagination.total, 1);
        assert.equal((await viewer('GET', '/courses?page=1')).json.pagination.total, 0);
    });

    it('[core] GET /courses/:courseId — 허용된 강의가 있는 학생만 강좌 상세를 조회한다', async () => {
        const course = await Course.findByPk(sampleCourseId);
        const result = await student('GET', `/courses/${sampleCourseId}`);
        assert.equal(result.status, 200);
        assert.equal(result.json.course.id, sampleCourseId);
        assert.equal(result.json.course.title, course.title);
        assert.equal(result.json.course.description, course.description);
        assert.equal((await viewer('GET', `/courses/${sampleCourseId}`)).status, 403);
        assert.equal((await admin('GET', '/courses/999999')).status, 404);
        assert.equal((await admin('GET', '/courses/not-a-number')).status, 400);
    });

    it('POST /courses — 관리자만 강좌를 만든다', async () => {
        assert.equal(
            (await student('POST', '/courses', { title: '위조', description: '위조' })).status,
            403,
        );
        assert.equal((await admin('POST', '/courses', {})).status, 400);
        const created = await admin('POST', '/courses', courseData);
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.course.title, '고등 수학 심화반');
        const courseId = created.json.course.id;
        assert.equal((await Course.findByPk(courseId)).teacher, '테스트 강사');
    });

    it('PATCH /courses/:courseId — 강좌 수정, 빈 요청·학생 요청 거절', async () => {
        const { id: courseId } = await Course.create(courseData);
        const edited = await admin('PATCH', `/courses/${courseId}`, { title: '수정된 강좌' });
        assert.equal(edited.status, 200);
        assert.equal(edited.json.course.title, '수정된 강좌');
        assert.equal((await admin('PATCH', `/courses/${courseId}`, {})).status, 400);
        assert.equal(
            (await student('PATCH', `/courses/${courseId}`, { title: '위조' })).status,
            403,
        );
    });

    it('PATCH /courses/:courseId/status — 공개·비공개 전환', async () => {
        const hidden = await admin('PATCH', `/courses/${sampleCourseId}/status`, {
            isPublished: false,
        });
        assert.equal(hidden.status, 200, hidden.json?.message);
        assert.equal(hidden.json.course.is_published, false);
        assert.equal((await student('GET', `/courses/${sampleCourseId}`)).status, 403);
        await admin('PATCH', `/courses/${sampleCourseId}/status`, { isPublished: true });
        assert.equal((await student('GET', `/courses/${sampleCourseId}`)).status, 200);
        assert.equal(
            (await student('PATCH', `/courses/${sampleCourseId}/status`, { isPublished: false }))
                .status,
            403,
        );
    });

    it('DELETE /courses/:courseId — 강좌 삭제', async () => {
        const { id: courseId } = await Course.create(courseData);
        assert.equal((await student('DELETE', `/courses/${courseId}`)).status, 403);
        assert.equal((await admin('DELETE', `/courses/${courseId}`)).status, 200);
        assert.equal((await admin('GET', `/courses/${courseId}`)).status, 404);
    });
});
