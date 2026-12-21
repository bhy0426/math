const fs = require('node:fs');
const { fail } = require('../../shared/helpers');
const { getCourse, getLecture } = require('../courses/access');
const { streamingEnabled } = require('./config');
const { removeVideo, videoPath } = require('./media-files');
const chunkUpload = require('./chunk-upload');
const { cancelConversion, queueConversion, hlsPath, removeHls, storedFile } = require('./video');

// 강의 등록·수정 요청에서 새 영상 파일을 꺼낸다. 새 영상이 없으면 undefined를 돌려준다.
async function takeVideo(file, body, courseId, user) {
    if (file) return file;
    if (!body.uploadId) return undefined;
    if (!streamingEnabled())
        fail(400, '영상 파일 업로드가 꺼져 있습니다. 유튜브 링크를 등록하세요.');
    return chunkUpload.takeUpload(body.uploadId, courseId, user);
}

// 강의를 삭제한 뒤 서버에 남은 원본과 HLS 파일을 지운다. 유튜브 강의는 지울 파일이 없다.
async function removeLectureFiles(lecture) {
    await removeVideo(lecture.video_file);
    await removeHls(lecture.hls_key);
}

// 조각 업로드를 시작한다. 강좌가 있고 관리할 수 있는지 먼저 확인한다.
async function startUpload(courseId, body, user) {
    const course = await getCourse(courseId, user);
    return chunkUpload.start(body, course.id, user);
}

// 이 서버에 재생 가능한 HLS 목록이 있는지 확인한다.
async function hlsReady(lecture) {
    return Boolean(
        lecture.hls_key &&
        lecture.video_status === 'READY' &&
        (await storedFile(hlsPath(lecture.hls_key, 'index.m3u8'))),
    );
}

// 서버에 저장된 영상의 재생 주소를 만든다. 시청 권한은 호출하는 쪽에서 이미 확인했다.
async function playback(lecture) {
    if (!lecture.video_file) fail(409, '등록된 영상이 없습니다.');
    const hls = await hlsReady(lecture);
    if (!hls && !(await storedFile(videoPath(lecture.video_file))))
        fail(404, '이 서버의 영상 저장소에 파일이 없습니다.');
    return {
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

async function original(courseId, lectureId, range, user) {
    const lecture = await getLecture(courseId, lectureId, user);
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
    takeVideo,
    removeLectureFiles,
    cancelConversion,
    startUpload,
    playback,
    convert,
    hlsFile,
    original,
    openStream,
};
