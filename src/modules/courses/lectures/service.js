const textFilter = require('../../../shared/text-filter');
const { Lecture, LectureAccess } = require('../../../models');
const {
    parseRequiredText,
    parseBoolean,
    parsePositiveInteger,
    fail,
} = require('../../../shared/helpers');
const { listPage } = require('../../../shared/list-page');
const { getCourse, getLecture, publicLecture, accessWhere } = require('../access');
const { parseYoutubeUrl, youtubeEmbedUrl } = require('../youtube');
const { streamingEnabled } = require('../../streaming/config');
const { checkVideo } = require('../../streaming/upload');
const { removeVideo } = require('../../streaming/media-files');
const { queueConversion, cleanupHls } = require('../../streaming/video');
const streaming = require('../../streaming/service');

async function list(courseId, query, user) {
    const course = await getCourse(courseId, user);
    const options = {
        where: { course_id: course.id, ...textFilter(query.q) },
        order: [
            ['position', 'ASC'],
            ['id', 'ASC'],
        ],
    };
    if (!user.canManage) {
        options.where.is_published = true;
        options.include = {
            model: LectureAccess,
            as: 'access',
            where: accessWhere(user.id),
            attributes: [],
            required: true,
        };
    }
    const page = await listPage(Lecture, 'lectures', query, options);
    const result = { ...page, course: course.title, lectures: page.lectures.map(publicLecture) };
    // 관리자 화면은 이 값을 보고 영상 파일 입력칸을 보여 줄지 정한다.
    if (user.canManage) result.streamingEnabled = streamingEnabled();
    return result;
}

async function create(courseId, body, file, user) {
    let saved = false;
    try {
        const course = await getCourse(courseId, user);
        const values = {
            course_id: course.id,
            title: parseRequiredText(body.title, '강의 제목'),
            description: body.description
                ? parseRequiredText(body.description, '강의 설명', 10000)
                : '',
            position: body.position === undefined ? 1 : parsePositiveInteger(body.position),
            is_published: body.isPublished === undefined ? true : parseBoolean(body.isPublished),
            youtube_id: parseYoutubeUrl(body.youtubeUrl),
        };
        // 조각으로 미리 올린 영상은 제목 등 입력값 검사를 통과한 뒤에 가져온다.
        file = await streaming.takeVideo(file, body, courseId, user);
        const lecture = await Lecture.create({
            ...values,
            video_file: file?.filename || null,
            mime_type: await checkVideo(file),
        });
        saved = true;
        if (file) await queueConversion(lecture.id, file.filename);
        return {
            message:
                file || lecture.youtube_id
                    ? '강의·영상 등록 완료'
                    : '강의 등록 완료. 영상은 아직 등록되지 않았습니다.',
            lecture: publicLecture(await getLecture(course.id, lecture.id, user)),
        };
    } catch (error) {
        if (!saved) await removeVideo(file?.filename);
        throw error;
    }
}

async function edit(courseId, lectureId, body, file, user) {
    let saved = false;
    try {
        const lecture = await getLecture(courseId, lectureId, user);
        const previousFile = lecture.video_file,
            previousHls = lecture.hls_key;
        const values = {};
        if (body.title !== undefined) values.title = parseRequiredText(body.title, '강의 제목');
        if (body.description !== undefined)
            values.description =
                body.description === ''
                    ? ''
                    : parseRequiredText(body.description, '강의 설명', 10000);
        if (body.position !== undefined) values.position = parsePositiveInteger(body.position);
        if (body.isPublished !== undefined) values.is_published = parseBoolean(body.isPublished);
        if (body.youtubeUrl !== undefined) values.youtube_id = parseYoutubeUrl(body.youtubeUrl);
        file = await streaming.takeVideo(file, body, courseId, user);
        if (file) {
            Object.assign(values, {
                video_file: file.filename,
                mime_type: await checkVideo(file),
                hls_key: null,
                video_status: 'PROCESSING',
            });
        }
        if (!Object.keys(values).length) fail(400, '수정할 강의 항목을 입력하세요.');
        await lecture.update(values);
        saved = true;
        if (file) {
            // 새 파일 검증·DB 저장 후에만 기존 변환을 취소하고 새 변환을 시작한다.
            await queueConversion(lecture.id, file.filename);
            await cleanupHls(previousHls);
            await removeVideo(previousFile);
        }
        return {
            message: '강의 수정 완료',
            lecture: publicLecture(await getLecture(courseId, lecture.id, user)),
        };
    } catch (error) {
        if (!saved) await removeVideo(file?.filename);
        throw error;
    }
}

async function remove(courseId, lectureId, user) {
    const lecture = await getLecture(courseId, lectureId, user);
    await streaming.cancelConversion(lecture.id);
    await lecture.destroy();
    await streaming.removeLectureFiles(lecture);
    return { message: '강의 삭제 완료' };
}

async function detail(courseId, lectureId, user) {
    return { lecture: publicLecture(await getLecture(courseId, lectureId, user)) };
}

// 시청 권한을 확인한 뒤에만 재생 주소를 알려 준다. 유튜브 링크가 있으면 유튜브로 재생한다.
async function playback(courseId, lectureId, user) {
    const lecture = await getLecture(courseId, lectureId, user);
    if (lecture.youtube_id)
        return {
            lecture: publicLecture(lecture),
            format: 'youtube',
            playbackUrl: youtubeEmbedUrl(lecture.youtube_id),
        };
    if (!streamingEnabled()) fail(409, '아직 유튜브 링크가 등록되지 않은 강의입니다.');
    return { lecture: publicLecture(lecture), ...(await streaming.playback(lecture)) };
}

module.exports = { list, detail, create, edit, remove, playback };
