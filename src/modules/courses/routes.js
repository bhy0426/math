const router = require('express').Router();
const { requireLogin, requireManagementAccess } = require('../../middleware/authorize');
const service = require('./service');

router.use(requireLogin);
router.use('/:courseId/lectures', require('./lectures/routes'));
router.get('/', async (req, res) => res.json(await service.list(req.query, req.user)));
router.post('/', requireManagementAccess, async (req, res) =>
    res.status(201).json(await service.create(req.body)),
);
router.get('/:courseId', async (req, res) =>
    res.json(await service.detail(req.params.courseId, req.user)),
);
router.patch('/:courseId', requireManagementAccess, async (req, res) =>
    res.json(await service.edit(req.params.courseId, req.body, req.user)),
);
router.delete('/:courseId', requireManagementAccess, async (req, res) =>
    res.json(await service.remove(req.params.courseId, req.user)),
);
router.patch('/:courseId/status', requireManagementAccess, async (req, res) =>
    res.json(await service.changePublishStatus(req.params.courseId, req.body, req.user)),
);

module.exports = router;
