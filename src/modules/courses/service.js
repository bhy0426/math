const { Op, col } = require('sequelize');
const { Course, Lecture, LectureAccess } = require('../../models');
const { parseRequiredText, parseBoolean, fail } = require('../../shared/helpers');
const { getCourse, accessWhere } = require('./access');
const streaming = require('../streaming/service');

const textFilter = require('../../shared/text-filter');
const { listPage } = require('../../shared/list-page');

// 메인 공개 영역용 요약만 조회한다. 개별 강의와 수강 권한은 포함하지 않는다.
function publicCoursePreview(limit) {
    return Course.findAll({
        where: { is_published: true },
        attributes: ['title', 'teacher', 'description'],
        order: [['id', 'DESC']],
        limit,
        raw: true,
    });
}

// 강좌 목록과 통합 검색에서 같은 수강 범위를 사용한다.
async function courseScope(user) {
    const where = {};
    if (!user.canManage) {
        const grants = await LectureAccess.findAll({
            where: accessWhere(user.id),
            attributes: [[col('lecture.course_id'), 'courseId']],
            include: {
                model: Lecture,
                as: 'lecture',
                where: { is_published: true },
                attributes: [],
            },
            group: [col('lecture.course_id')],
            raw: true,
        });
        where.id = { [Op.in]: grants.map(({ courseId }) => courseId) };
        where.is_published = true;
    }
    return where;
}

async function list(query, user) {
    const where = { ...(await courseScope(user)), ...textFilter(query.q) };
    const result = await listPage(Course, 'courses', query, { where, order: [['id', 'DESC']] }, [
        'id',
        'title',
        'description',
        'teacher',
        'is_published',
    ]);
    // 화면에서 순서 번호를 매길 수 있도록 볼 수 있는 강좌의 전체 개수를 함께 보낸다.
    if (result.pagination) result.pagination.total = await Course.count({ where });
    return result;
}
async function detail(courseId, user) {
    return { course: await getCourse(courseId, user) };
}
async function create(body) {
    const course = await Course.create({
        title: parseRequiredText(body.title, '강좌명'),
        description: parseRequiredText(body.description, '강좌 설명', 10000),
        teacher:
            body.teacher === undefined || body.teacher === ''
                ? ''
                : parseRequiredText(body.teacher, '강사 이름', 80),
        is_published: body.isPublished === undefined ? true : parseBoolean(body.isPublished),
    });
    return { message: '강좌 등록 완료', course };
}
async function edit(courseId, body, user) {
    const course = await getCourse(courseId, user);
    const changes = {};
    if (body.title !== undefined) changes.title = parseRequiredText(body.title, '강좌명');
    if (body.description !== undefined)
        changes.description = parseRequiredText(body.description, '강좌 설명', 10000);
    if (body.teacher !== undefined)
        changes.teacher =
            body.teacher === '' ? '' : parseRequiredText(body.teacher, '강사 이름', 80);
    if (body.isPublished !== undefined) changes.is_published = parseBoolean(body.isPublished);
    if (!Object.keys(changes).length) fail(400, '수정할 강좌 항목을 입력하세요.');
    await course.update(changes);
    return { message: '강좌 수정 완료', course };
}
async function remove(courseId, user) {
    const course = await getCourse(courseId, user);
    const lectures = await Lecture.findAll({ where: { course_id: course.id } });
    await Promise.all(lectures.map((lecture) => streaming.cancelConversion(lecture.id)));
    await course.destroy();
    await Promise.all(lectures.map((lecture) => streaming.removeLectureFiles(lecture)));
    return { message: '강좌 삭제 완료' };
}
async function changePublishStatus(courseId, body, user) {
    const result = await edit(courseId, { isPublished: parseBoolean(body.isPublished) }, user);
    return { ...result, message: '강좌 공개 상태 변경 완료' };
}

module.exports = {
    list,
    detail,
    create,
    edit,
    remove,
    changePublishStatus,
    publicCoursePreview,
    courseScope,
};
