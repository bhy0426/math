// 큰 강의 영상을 여러 조각으로 나눠 받는다.
// Cloudflare는 요청 하나를 100MB까지만 받기 때문에, 화면은 영상을 50MiB 조각으로 잘라 순서대로 보낸다.
// 서버는 조각을 chunks/<uploadId>.part 파일 하나에 이어 붙이고, 진행 상황은 chunks/<uploadId>.json에 적는다.
// 다 받은 뒤 강의 등록·수정 요청에 uploadId가 오면 완성된 파일을 영상 폴더로 옮긴다.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { fail, parsePositiveInteger } = require('../../shared/helpers');
const { uploadDir } = require('../../shared/media-files');

const maxVideoBytes = 5 * 1024 * 1024 * 1024; // 영상 하나의 최대 크기: 5GiB
const chunkBytes = Number(process.env.VIDEO_CHUNK_BYTES) || 50 * 1024 * 1024; // 테스트에서만 작게 바꾼다.
const keepHours = 24; // 이 시간 동안 이어서 올리지 않은 업로드는 지운다.
const chunkDir = path.join(uploadDir, 'chunks');
const busy = new Set(); // 지금 저장 중인 uploadId. 같은 업로드를 동시에 고치지 않게 막는다.

function uploadFiles(uploadId) {
    if (!/^[a-f0-9-]{36}$/.test(uploadId || '')) fail(404, '업로드 정보를 찾을 수 없습니다.');
    return {
        info: path.join(chunkDir, uploadId + '.json'),
        part: path.join(chunkDir, uploadId + '.part'),
    };
}

async function readUpload(uploadId, courseId, user) {
    const files = uploadFiles(uploadId);
    let data;
    try {
        data = JSON.parse(await fs.promises.readFile(files.info, 'utf8'));
    } catch (error) {
        if (error.code === 'ENOENT')
            fail(404, '업로드 정보를 찾을 수 없습니다. 영상을 처음부터 다시 올려 주세요.');
        throw error;
    }
    if (data.userId !== user.id) fail(403, '본인이 시작한 업로드만 이어서 올릴 수 있습니다.');
    if (data.courseId == null)
        fail(409, '업데이트 전 시작한 업로드입니다. 영상을 처음부터 다시 올려 주세요.');
    if (data.courseId !== parsePositiveInteger(courseId))
        fail(404, '이 강좌에서 시작한 업로드가 아닙니다.');
    return { ...files, data };
}

// 진행 상황 파일은 임시 파일에 다 쓴 뒤 이름을 바꿔서, 중간에 끊겨도 반쯤 쓴 내용이 남지 않게 한다.
async function writeProgress(file, data) {
    await fs.promises.writeFile(file + '.tmp', JSON.stringify(data));
    await fs.promises.rename(file + '.tmp', file);
}

// 같은 업로드에 대한 요청이 동시에 오면 하나만 처리한다.
async function withUpload(uploadId, work) {
    if (busy.has(uploadId))
        fail(409, '같은 영상의 다른 조각을 저장하고 있습니다. 잠시 후 다시 시도하세요.');
    busy.add(uploadId);
    try {
        return await work();
    } finally {
        busy.delete(uploadId);
    }
}

async function start(body, courseId, user) {
    const extension = path.extname(String(body.filename || '')).toLowerCase();
    if (!['.mp4', '.webm'].includes(extension)) fail(400, 'MP4 또는 WebM 영상만 업로드하세요.');
    const size = Number(body.size);
    if (!Number.isSafeInteger(size) || size <= 0) fail(400, '영상 크기를 확인하세요.');
    if (size > maxVideoBytes) fail(413, '영상은 5GB 이하만 업로드할 수 있습니다.');
    await fs.promises.mkdir(chunkDir, { recursive: true });
    // 원본과 HLS 변환본을 함께 저장하므로 영상 크기의 2배 이상 빈 공간이 있어야 시작한다.
    const disk = await fs.promises.statfs(chunkDir);
    if (disk.bavail * disk.bsize < size * 2)
        fail(507, '서버 저장 공간이 부족합니다. 관리자에게 문의하세요.');
    const uploadId = crypto.randomUUID();
    const files = uploadFiles(uploadId);
    await fs.promises.writeFile(files.part, '');
    await writeProgress(files.info, { userId: user.id, courseId, extension, size, received: 0 });
    return { uploadId, chunkSize: chunkBytes, chunkCount: Math.ceil(size / chunkBytes) };
}

// 조각은 0번부터 순서대로 받는다. 이미 받은 조각을 다시 보내면 같은 자리에 덮어쓴다(재시도용).
async function saveChunk({ courseId, uploadId, index }, request, user) {
    return withUpload(uploadId, async () => {
        const upload = await readUpload(uploadId, courseId, user);
        const { size, received } = upload.data;
        const number = Number(index);
        if (!Number.isInteger(number) || number < 0 || number >= Math.ceil(size / chunkBytes))
            fail(400, '조각 번호를 확인하세요.');
        const startByte = number * chunkBytes;
        if (startByte > received)
            fail(409, `${Math.floor(received / chunkBytes)}번 조각부터 순서대로 보내세요.`);

        // 마지막 조각만 chunkBytes보다 작을 수 있다.
        const expected = Math.min(chunkBytes, size - startByte);
        const declared = Number(request.get('content-length'));
        if (declared > expected) fail(413, '조각이 정해진 크기보다 큽니다.');
        if (declared < expected) fail(400, '조각 크기가 맞지 않습니다. 같은 조각을 다시 보내세요.');

        // Content-Length를 속인 요청에 대비해 실제로 받은 바이트 수도 센다.
        let written = 0;
        const countBytes = new Transform({
            transform(piece, encoding, done) {
                written += piece.length;
                if (written > expected) return done(new Error('조각이 정해진 크기보다 큽니다.'));
                done(null, piece);
            },
        });
        await pipeline(
            request,
            countBytes,
            fs.createWriteStream(upload.part, { flags: 'r+', start: startByte }),
        );
        if (written !== expected) fail(400, '조각이 중간에 끊겼습니다. 같은 조각을 다시 보내세요.');

        upload.data.received = Math.max(received, startByte + expected);
        await writeProgress(upload.info, upload.data);
        return { received: upload.data.received, size, complete: upload.data.received === size };
    });
}

// 강의 등록·수정에서 호출한다. 다 받은 파일을 영상 폴더로 옮기고, multer가 주는 것과 같은 모양으로 돌려준다.
async function takeUpload(uploadId, courseId, user) {
    return withUpload(uploadId, async () => {
        const upload = await readUpload(uploadId, courseId, user);
        if (upload.data.received !== upload.data.size)
            fail(409, '영상 조각을 아직 다 받지 못했습니다.');
        const filename = crypto.randomUUID() + upload.data.extension;
        const target = path.join(uploadDir, filename);
        await fs.promises.rename(upload.part, target);
        await fs.promises.rm(upload.info, { force: true });
        return { path: target, filename, originalname: filename };
    });
}

async function cancel({ courseId, uploadId }, user) {
    return withUpload(uploadId, async () => {
        const upload = await readUpload(uploadId, courseId, user);
        await fs.promises.rm(upload.part, { force: true });
        await fs.promises.rm(upload.info, { force: true });
        return { message: '영상 업로드를 취소했습니다.' };
    });
}

// 서버가 주기적으로 호출한다. 오래 방치된 조각 파일을 지워 디스크를 비운다.
async function removeStaleUploads() {
    let names;
    try {
        names = await fs.promises.readdir(chunkDir);
    } catch (error) {
        if (error.code === 'ENOENT') return;
        throw error;
    }
    const limit = Date.now() - keepHours * 60 * 60 * 1000;
    for (const name of names) {
        if (busy.has(name.split('.')[0])) continue;
        const file = path.join(chunkDir, name);
        const info = await fs.promises.stat(file).catch(() => null);
        if (info && info.mtimeMs < limit) await fs.promises.rm(file, { force: true });
    }
}

module.exports = { maxVideoBytes, start, saveChunk, takeUpload, cancel, removeStaleUploads };
