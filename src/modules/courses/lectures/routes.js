const router = require('express').Router({ mergeParams: true });
const { requireManagementAccess } = require('../../../middleware/authorize');
const { uploadVideo } = require('../upload');
const chunkUpload = require('../chunk-upload');
const service = require('./service');

router.get('/', async (req, res) =>
    res.json(await service.list(req.params.courseId, req.query, req.user)),
);
// 큰 영상은 조각으로 나눠 올린 뒤, 강의 등록·수정 요청에 uploadId를 보낸다.
router.post('/uploads', requireManagementAccess, async (req, res) =>
    res.status(201).json(await service.startUpload(req.params.courseId, req.body, req.user)),
);
router.put('/uploads/:uploadId/chunks/:index', requireManagementAccess, async (req, res) =>
    res.json(await chunkUpload.saveChunk(req.params.uploadId, req.params.index, req, req.user)),
);
router.delete('/uploads/:uploadId', requireManagementAccess, async (req, res) =>
    res.json(await chunkUpload.cancel(req.params.uploadId, req.user)),
);
router.post('/', requireManagementAccess, uploadVideo, async (req, res) =>
    res.status(201).json(await service.create(req.params.courseId, req.body, req.file, req.user)),
);
router.patch('/:lectureId', requireManagementAccess, uploadVideo, async (req, res) =>
    res.json(
        await service.edit(req.params.courseId, req.params.lectureId, req.body, req.file, req.user),
    ),
);
router.delete('/:lectureId', requireManagementAccess, async (req, res) =>
    res.json(await service.remove(req.params.courseId, req.params.lectureId, req.user)),
);
router.post('/:lectureId/playback', async (req, res) =>
    res.json(await service.playback(req.params.courseId, req.params.lectureId, req.user)),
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
router.get('/:lectureId', async (req, res) => {
    const result = await service.original(
        req.params.courseId,
        req.params.lectureId,
        req.query.info,
        req.headers.range,
        req.user,
    );
    if (result.json) return res.json(result.json);
    res.status(result.status).set(result.headers);
    if (!result.filename) return res.end();
    const stream = service.openStream(result);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
});

module.exports = router;
