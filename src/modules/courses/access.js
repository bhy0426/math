const { Op } = require('sequelize');
const { Course, Lecture, LectureAccess } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');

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
            where: { course_id: course.id, is_published: true },
            include: {
                model: LectureAccess,
                as: 'access',
                where: accessWhere(user.id),
                required: true,
            },
        });
        if (!course.is_published || !lecture) fail(403, '이 강좌에 접근할 권한이 없습니다.');
    }
    return course;
}

async function getLecture(courseId, lectureId, user) {
    const course = parsePositiveInteger(courseId);
    const id = parsePositiveInteger(lectureId);
    const scope = { id, course_id: course };
    if (user.canManage) {
        const lecture = await Lecture.findOne({ where: scope });
        if (lecture) return lecture;
    } else {
        const lecture = await Lecture.findOne({
            where: { ...scope, is_published: true },
            include: [
                { model: Course, as: 'course', where: { is_published: true }, attributes: [] },
                {
                    model: LectureAccess,
                    as: 'access',
                    where: accessWhere(user.id),
                    attributes: [],
                },
            ],
            subQuery: false,
        });
        if (lecture) return lecture;
    }

    // Keep the previous 404/403 distinction when the fast authorized lookup misses.
    await getCourse(course, user);
    if (!user.canManage && (await Lecture.count({ where: scope })))
        fail(403, '이 강의의 시청 권한이 없습니다.');
    fail(404, '해당 강좌의 강의가 아닙니다.');
}

function publicLecture(lecture) {
    const { video_file, mime_type, hls_key, video_status, ...safe } = lecture.get
        ? lecture.get({ plain: true })
        : lecture;
    return {
        ...safe,
        videoStatus: video_file
            ? video_status === 'NO_VIDEO'
                ? 'ORIGINAL'
                : video_status || 'ORIGINAL'
            : 'NO_VIDEO',
    };
}

module.exports = { accessWhere, accessPeriod, getCourse, getLecture, publicLecture };
