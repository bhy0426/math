// 자체 스트리밍 API. 주소는 모두 /api/courses/:courseId/lectures 아래에 있다.
// STREAMING_ENABLED=true일 때만 강의 라우터가 이 파일을 연결한다.
const router = require('express').Router({ mergeParams: true });
const { requireManagementAccess } = require('../../middleware/authorize');
const chunkUpload = require('./chunk-upload');
const service = require('./service');

// 큰 영상은 조각으로 나눠 올린 뒤, 강의 등록·수정 요청에 uploadId를 보낸다.
router.post('/uploads', requireManagementAccess, async (req, res) =>
    res.status(201).json(await service.startUpload(req.params.courseId, req.body, req.user)),
);
router.put('/uploads/:uploadId/chunks/:index', requireManagementAccess, async (req, res) =>
    res.json(await chunkUpload.saveChunk(req.params, req, req.user)),
);
router.delete('/uploads/:uploadId', requireManagementAccess, async (req, res) =>
    res.json(await chunkUpload.cancel(req.params, req.user)),
);
router.post('/:lectureId/convert', requireManagementAccess, async (req, res) =>
    res
        .status(202)
        .json(await service.convert(req.params.courseId, req.params.lectureId, req.user)),
);
router.get('/:lectureId/hls/:key/:asset', async (req, res) => {
    const result = await service.hlsFile(
        req.params.courseId,
        req.params.lectureId,
        req.params.key,
        req.params.asset,
        req.user,
    );
    res.set('Cache-Control', 'private, no-store').type(result.contentType);
    res.sendFile(result.filename, { dotfiles: 'allow' });
});
router.get('/:lectureId', async (req, res, next) => {
    // ?info=1은 파일이 아니라 강의 정보를 묻는 요청이므로 강의 라우터로 넘긴다.
    if (req.query.info === '1') return next();
    const result = await service.original(
        req.params.courseId,
        req.params.lectureId,
        req.headers.range,
        req.user,
    );
    res.status(result.status).set(result.headers);
    if (!result.filename) return res.end();
    const stream = service.openStream(result);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
});

module.exports = router;
