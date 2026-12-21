const path = require('node:path');
const fs = require('node:fs/promises');
const { fail } = require('../../shared/helpers');

const uploadDir = path.resolve(process.env.UPLOAD_DIR || '.local/uploads');
function videoPath(filename) {
    if (!filename || path.basename(filename) !== filename)
        fail(400, '올바르지 않은 영상 경로입니다.');
    return path.join(uploadDir, filename);
}
async function removeVideo(filename) {
    if (!filename) return;
    try {
        await fs.unlink(videoPath(filename));
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
}

module.exports = { uploadDir, videoPath, removeVideo };
