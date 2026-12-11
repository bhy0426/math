const router = require('express').Router();
const { requireLogin, requireManagementAccess } = require('../../middleware/authorize');
const service = require('./service');

router.use(requireLogin);
router.get('/', async (req, res) => res.json(await service.list(req.query)));
router.get('/popup', async (req, res) => res.json(await service.popup()));
router.post('/', requireManagementAccess, async (req, res) =>
    res.status(201).json(await service.create(req.body, req.user.id, req.get('Idempotency-Key'))),
);
router.get('/:boardId', async (req, res) => res.json(await service.detail(req.params.boardId)));
router.patch('/:boardId', requireManagementAccess, async (req, res) =>
    res.json(await service.edit(req.params.boardId, req.body)),
);
router.delete('/:boardId', requireManagementAccess, async (req, res) =>
    res.json(await service.remove(req.params.boardId)),
);
router.patch('/:boardId/pin', requireManagementAccess, async (req, res) =>
    res.json(await service.pin(req.params.boardId, req.body)),
);

module.exports = router;
