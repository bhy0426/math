const fs = require('node:fs');
const titleFilter = require('../title-filter');
const { Lecture, LectureAccess } = require('../../../models');
const {
    parseRequiredText,
    parseBoolean,
    parsePositiveInteger,
    fail,
} = require('../../../shared/helpers');
const { removeVideo, videoPath } = require('../../../shared/media-files');
const { getCourse, getLecture, publicLecture, accessWhere } = require('../access');
const { checkVideo } = require('../upload');
const chunkUpload = require('../chunk-upload');
const {
    cancelConversion,
    queueConversion,
    hlsPath,
    removeHls,
    cleanupHls,
    storedFile,
} = require('../video');

const { listPage } = require('../../../shared/list-page');

async function list(courseId, query, user) {
    const course = await getCourse(courseId, user);
    const options = {
        where: { course_id: course.id, ...titleFilter(query.q) },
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
    return { ...page, course: course.title, lectures: page.lectures.map(publicLecture) };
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
        };
        // 조각으로 미리 올린 영상은 제목 등 입력값 검사를 통과한 뒤에 가져온다.
        if (!file && body.uploadId)
            file = await chunkUpload.takeUpload(body.uploadId, courseId, user);
        const lecture = await Lecture.create({
            ...values,
            video_file: file?.filename || null,
            mime_type: await checkVideo(file),
        });
        saved = true;
        if (file) await queueConversion(lecture.id, file.filename);
        return {
            message: file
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
        if (!file && body.uploadId)
            file = await chunkUpload.takeUpload(body.uploadId, courseId, user);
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

// 조각 업로드를 시작한다. 강좌가 있고 관리할 수 있는지 먼저 확인한다.
async function startUpload(courseId, body, user) {
    const course = await getCourse(courseId, user);
    return chunkUpload.start(body, course.id, user);
}

async function remove(courseId, lectureId, user) {
    const lecture = await getLecture(courseId, lectureId, user);
    await cancelConversion(lecture.id);
    await lecture.destroy();
    await removeVideo(lecture.video_file);
    await removeHls(lecture.hls_key);
    return { message: '강의 삭제 완료' };
}

// 이 서버에 재생 가능한 HLS 목록이 있는지 확인한다.
async function hlsReady(lecture) {
    return Boolean(
        lecture.hls_key &&
        lecture.video_status === 'READY' &&
        (await storedFile(hlsPath(lecture.hls_key, 'index.m3u8'))),
    );
}

async function playback(courseId, lectureId, user) {
    const lecture = await getLecture(courseId, lectureId, user);
    if (!lecture.video_file) fail(409, '등록된 영상이 없습니다.');
    const hls = await hlsReady(lecture);
    if (!hls && !(await storedFile(videoPath(lecture.video_file))))
        fail(404, '이 서버의 영상 저장소에 파일이 없습니다.');
    return {
        lecture: publicLecture(lecture),
        format: hls ? 'hls' : 'original',
        playbackUrl:
            `/api/courses/${lecture.course_id}/lectures/${lecture.id}` +
            (hls ? `/hls/${lecture.hls_key}/index.m3u8` : ''),
    };
}

async function convert(courseId, lectureId, user) {
    const lecture = await getLecture(courseId, lectureId, user);
    if (!lecture.video_file) fail(409, '등록된 영상이 없습니다.');
    if (!(await storedFile(videoPath(lecture.video_file))))
        fail(404, '이 서버의 영상 저장소에 원본이 없습니다.');
    if (lecture.video_status === 'PROCESSING') fail(409, '변환 중입니다.');
    await queueConversion(lecture.id, lecture.video_file);
    return { message: '영상 변환을 시작했습니다.' };
}

async function hlsFile(courseId, lectureId, key, asset, user) {
    const lecture = await getLecture(courseId, lectureId, user);
    if (lecture.hls_key !== key || lecture.video_status !== 'READY')
        fail(404, '재생 가능한 영상이 아닙니다.');
    const filename = hlsPath(key, asset);
    if (!(await storedFile(filename))) fail(404, '이 서버의 영상 저장소에 파일이 없습니다.');
    return {
        filename,
        contentType: asset.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t',
    };
}

async function original(courseId, lectureId, info, range, user) {
    const lecture = await getLecture(courseId, lectureId, user);
    if (info === '1') return { json: { lecture: publicLecture(lecture) } };
    if (!lecture.video_file) fail(409, '등록된 영상이 없습니다.');
    // HLS 변환이 끝난 강의의 원본 파일은 관리자만 받는다. 학생은 HLS로만 재생한다.
    if (!user.canManage && (await hlsReady(lecture)))
        fail(403, '이 강의는 스트리밍으로만 재생할 수 있습니다.');
    const filename = videoPath(lecture.video_file);
    const file = await storedFile(filename);
    if (!file) fail(404, '이 서버의 영상 저장소에 원본이 없습니다.');
    const size = file.size;
    const bounds = readByteRange(range, size);
    if (!bounds) return { status: 416, headers: { 'Content-Range': 'bytes */' + size } };
    const { start, end } = bounds;
    return {
        filename,
        start,
        end,
        status: range ? 206 : 200,
        headers: {
            'Content-Type': lecture.mime_type,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Cache-Control': 'private, no-store',
            ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
        },
    };
}

function readByteRange(range, size) {
    if (!range) return { start: 0, end: size - 1 };
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return null;
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) return null;
    return { start, end };
}

function openStream(result) {
    return fs.createReadStream(result.filename, { start: result.start, end: result.end });
}

module.exports = {
    list,
    create,
    edit,
    startUpload,
    remove,
    playback,
    convert,
    hlsFile,
    original,
    openStream,
};
