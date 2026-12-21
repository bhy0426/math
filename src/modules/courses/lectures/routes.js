const router = require('express').Router({ mergeParams: true });
const { requireManagementAccess } = require('../../../middleware/authorize');
const { streamingEnabled } = require('../../streaming/config');
const service = require('./service');

// 자체 스트리밍을 켠 경우에만 업로드·변환·파일 전송 API를 연결한다.
// 강의 등록·수정에서 영상 파일을 함께 받는 것도 이때만 가능하다.
let receiveVideo = (req, res, next) => next();
if (streamingEnabled()) {
    receiveVideo = require('../../streaming/upload').uploadVideo;
    router.use(require('../../streaming/routes'));
}

router.get('/', async (req, res) =>
    res.json(await service.list(req.params.courseId, req.query, req.user)),
);
router.post('/', requireManagementAccess, receiveVideo, async (req, res) =>
    res.status(201).json(await service.create(req.params.courseId, req.body, req.file, req.user)),
);
router.get('/:lectureId', async (req, res) =>
    res.json(await service.detail(req.params.courseId, req.params.lectureId, req.user)),
);
router.patch('/:lectureId', requireManagementAccess, receiveVideo, async (req, res) =>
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

module.exports = router;
