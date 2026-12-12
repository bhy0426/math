const express = require('express');
const path = require('node:path');

const legacyImageRoot = path.resolve(
    process.env.PAGE_LEGACY_MEDIA_DIR || '.local/page-media/legacy',
);

// 이관 도구가 검증한 공개 이미지의 예전 주소를 계속 제공한다.
function serveLegacyImages(root) {
    const serve = express.static(root, { index: false, redirect: false, dotfiles: 'deny' });
    return (req, res, next) => {
        if (
            !['GET', 'HEAD'].includes(req.method) ||
            !/\.(avif|gif|jpe?g|png|webp)$/i.test(req.path)
        )
            return res.sendStatus(404);
        res.set('X-Content-Type-Options', 'nosniff');
        return serve(req, res, (error) => (error ? next(error) : res.sendStatus(404)));
    };
}

module.exports = {
    legacyImageRoot,
    serveLegacyImages,
    legacyImages: serveLegacyImages(legacyImageRoot),
};
