const { Op } = require('sequelize');
const { Course, Lecture, LectureAccess } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');
const { streamingEnabled } = require('../streaming/config');

const defaultAccessDays = 30;

function accessWhere(userId) {
    const now = new Date();
    return { user_id: userId, starts_at: { [Op.lte]: now }, expires_at: { [Op.gt]: now } };
}

function accessPeriod(body) {
    const starts = body.startsAt ? new Date(body.startsAt) : new Date(Date.now() - 1000);
    const expires = body.expiresAt
        ? new Date(body.expiresAt)
        : new Date(Date.now() + defaultAccessDays * 24 * 60 * 60 * 1000);
    if (
        !Number.isFinite(starts.getTime()) ||
        !Number.isFinite(expires.getTime()) ||
        expires <= starts
    )
        fail(400, '유효한 시작일과 만료일을 입력하세요.');
    return { starts, expires };
}

async function getCourse(courseId, user) {
    const course = await Course.findByPk(parsePositiveInteger(courseId));
    if (!course) fail(404, '강좌가 없습니다.');
    if (!user.canManage) {
        const lecture = await Lecture.findOne({
            attributes: ['id'],
            where: { course_id: course.id, is_published: true },
            include: {
                model: LectureAccess,
                attributes: [],
                as: 'access',
                where: accessWhere(user.id),
                required: true,
            },
        });
        if (!course.is_published || !lecture) fail(403, '이 강좌에 접근할 권한이 없습니다.');
    }
    return course;
}

// 통합 검색과 개별 영상 접근에 같은 공개 상태·시청 기간을 적용한다.
function studentLectureScope(userId, courseAttributes = []) {
    return {
        where: { is_published: true },
        include: [
            {
                model: Course,
                as: 'course',
                where: { is_published: true },
                attributes: courseAttributes,
            },
            { model: LectureAccess, as: 'access', where: accessWhere(userId), attributes: [] },
        ],
        // 시청 권한은 회원과 강의별로 하나만 존재한다.
        subQuery: false,
    };
}

async function getLecture(courseId, lectureId, user) {
    const course = parsePositiveInteger(courseId);
    const id = parsePositiveInteger(lectureId);
    const scope = { id, course_id: course };
    const access = user.canManage ? {} : studentLectureScope(user.id);
    const lecture = await Lecture.findOne({ ...access, where: { ...scope, ...access.where } });
    if (lecture) return lecture;

    // 조회되지 않은 경우 강좌·강의가 없는지(404), 시청 권한이 없는지(403) 구분한다.
    await getCourse(course, user);
    if (!user.canManage && (await Lecture.count({ where: scope })))
        fail(403, '이 강의의 시청 권한이 없습니다.');
    fail(404, '해당 강좌의 강의가 아닙니다.');
}

// DB에 내부용 열을 추가해도 공개 강의 응답에 자동으로 포함되지 않게 한다.
function publicLecture(lecture) {
    const { id, course_id, title, description, position, is_published, created_at } = lecture;
    const youtubeId = lecture.youtube_id;
    let videoStatus = lecture.video_status;
    if (youtubeId) videoStatus = 'YOUTUBE';
    else if (!lecture.video_file || !streamingEnabled()) videoStatus = 'NO_VIDEO';
    else if (!videoStatus || videoStatus === 'NO_VIDEO') videoStatus = 'ORIGINAL';
    return {
        id,
        course_id,
        title,
        description,
        position,
        is_published,
        created_at,
        youtubeId,
        videoStatus,
    };
}

module.exports = {
    accessWhere,
    accessPeriod,
    getCourse,
    getLecture,
    publicLecture,
    studentLectureScope,
};
