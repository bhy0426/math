const router = require('express').Router();
const { requireLogin, requireManagementAccess } = require('../../middleware/authorize');
const service = require('./service');

router.use(requireLogin);
router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
});

router.get('/', async (req, res) => res.json(await service.list(req.user.id, req.query)));
router.get('/unread-count', async (req, res) => res.json(await service.unreadCount(req.user.id)));
router.post('/', requireManagementAccess, async (req, res) =>
    res.json(await service.send(req.user.id, req.body.boardId)),
);
router.patch('/read-all', async (req, res) => res.json(await service.markAllRead(req.user.id)));
router.patch('/:notificationId/read', async (req, res) =>
    res.json(await service.markRead(req.user.id, req.params.notificationId)),
);
router.delete('/read', async (req, res) => res.json(await service.removeRead(req.user.id)));

module.exports = router;
