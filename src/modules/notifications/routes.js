const router = require('express').Router();
const { requireLogin, requireManagementAccess } = require('../../middleware/authorize');
const service = require('./service');
const send = require('./send');

router.use(requireLogin);
router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
});

router.get('/', async (req, res) => res.json(await service.list(req.user.id, req.query)));
router.get('/unread-count', async (req, res) => res.json(await service.unreadCount(req.user.id)));
router.post('/', requireManagementAccess, async (req, res) =>
    res.json(await send.boardNotice(req.user.id, req.body)),
);
router.post('/messages', requireManagementAccess, async (req, res) =>
    res.json(await send.directMessage(req.user.id, req.body)),
);
router.patch('/read-all', async (req, res) => res.json(await service.markAllRead(req.user.id)));
router.patch('/:notificationId/read', async (req, res) =>
    res.json(await service.markRead(req.user.id, req.params.notificationId)),
);
router.delete('/read', async (req, res) => res.json(await service.removeRead(req.user.id)));

module.exports = router;
