const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const multer = require('multer');
const { imageSize } = require('image-size');
const { imageMimeTypes, maxImageBytes, maxImageMiB } = require('../../../shared/page-images.mjs');
const { PageImage } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');

const imageDirectory = path.resolve(process.env.PAGE_IMAGES_DIR || '.local/page-media/images');
const receiveFile = multer({
    limits: { fileSize: maxImageBytes, files: 1, fields: 3, fieldSize: 16000 },
}).single('file');

function receiveImage(req, res, next) {
    receiveFile(req, res, (error) => {
        if (error?.code === 'LIMIT_FILE_SIZE') {
            error.status = 413;
            error.message = `이미지는 ${maxImageMiB}MB 이하로 선택하세요.`;
        }
        next(error);
    });
}

async function listImages(query) {
    if (query.id !== undefined) {
        const image = await PageImage.findByPk(parsePositiveInteger(query.id));
        return { images: image ? [image] : [], hasNext: false };
    }
    const page = parsePositiveInteger(query.page ?? 1);
    const limit = 20;
    if (page > 50000) fail(400, '사진 목록의 페이지 범위를 확인하세요.');
    const rows = await PageImage.findAll({
        order: [['id', 'DESC']],
        limit: limit + 1,
        offset: (page - 1) * limit,
    });
    return { images: rows.slice(0, limit), hasNext: rows.length > limit };
}

async function uploadImage(file, body) {
    if (!file) fail(400, '사진 파일을 선택하세요.');
    const { title = path.parse(file.originalname).name, alt = '', caption = '' } = body;
    if (
        typeof title !== 'string' ||
        title.length > 255 ||
        typeof alt !== 'string' ||
        alt.length > 1000 ||
        typeof caption !== 'string' ||
        caption.length > 3000
    )
        fail(400, '사진 제목·대체 설명·캡션 길이를 확인하세요.');
    let info;
    try {
        info = imageSize(file.buffer);
    } catch {
        fail(415, 'JPG·PNG·WebP·GIF 사진을 선택하세요.');
    }
    if (
        !Object.hasOwn(imageMimeTypes, info.type) ||
        imageMimeTypes[info.type] !== file.mimetype ||
        !info.width ||
        !info.height
    )
        fail(415, '이미지 내용과 형식을 확인하세요.');
    const filename = randomUUID() + '.' + info.type;
    const url = '/api/pages/media/' + filename;
    const primary = { url, width: info.width, height: info.height };
    await fs.mkdir(imageDirectory, { recursive: true });
    const destination = path.join(imageDirectory, filename);
    await fs.writeFile(destination, file.buffer, { flag: 'wx' });
    try {
        return await PageImage.create({
            ...primary,
            title,
            alt,
            caption,
            mime: file.mimetype,
            sizes: { full: primary },
        });
    } catch (error) {
        await fs.unlink(destination);
        throw error;
    }
}

async function imageFile(filename) {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.(?:jpg|png|webp|gif)$/.test(filename))
        fail(404, '이미지가 없습니다.');
    const location = path.join(imageDirectory, filename);
    try {
        await fs.access(location);
    } catch (error) {
        if (error.code === 'ENOENT') fail(404, '이미지가 없습니다.');
        throw error;
    }
    return location;
}

module.exports = { receiveImage, listImages, uploadImage, imageFile };
