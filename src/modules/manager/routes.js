const router = require('express').Router();
const { requireManagementAccess } = require('../../middleware/authorize');
const service = require('./service');
const roles = require('./roles.service');
const access = require('./lecture-access.service');
const settings = require('./member-settings.service');
const keys = require('./social-keys.service');
const { appOrigin } = require('../auth/social-env');

router.use(requireManagementAccess);
router.use('/groups', require('./groups.routes'));
router.get('/member-fields', async (req, res) => {
    const data = await settings.readSettings();
    res.set('Cache-Control', 'no-store').json({
        ...data,
        keyAccess: await keys.accessFor(req.user.id),
    });
});

router.use('/social-keys', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = appOrigin();
    if (!origin || req.get('origin') !== origin || !req.is('application/json'))
        return res.status(403).json({ message: '등록한 사이트에서 다시 시도하세요.' });
    next();
});
router.post('/social-keys/:provider/reveal', async (req, res) =>
    res.json(await keys.useKeys(req.account, req.params.provider, 'reveal', req.body)),
);
router.put('/social-keys/:provider', async (req, res) =>
    res.json(await keys.useKeys(req.account, req.params.provider, 'save', req.body)),
);
router.patch('/member-fields', async (req, res) =>
    res.json(await settings.editFields(req.body, req.user.id)),
);
router.get('/users', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await service.listUsers(req.query)),
);
router.put('/users/:userId/note', async (req, res) =>
    res.set('Cache-Control', 'no-store').json(await service.saveNote(req.params.userId, req.body)),
);
router.get('/users/:userId', async (req, res) =>
    res.json({ user: await service.getUser(req.params.userId) }),
);
router.patch('/users/:userId', async (req, res) =>
    res.json(await service.editUser(req.params.userId, req.body, req.user.id)),
);
router.get('/users/:userId/role', async (req, res) =>
    res.json(await service.userRole(req.params.userId)),
);
router.patch('/users/:userId/role', async (req, res) =>
    res.json(await service.changeRole(req.params.userId, req.body)),
);
router.patch('/users/:userId/status', async (req, res) =>
    res.json(await service.changeStatus(req.params.userId, req.body)),
);
router.delete('/users/:userId', async (req, res) =>
    res.json(await service.removeUser(req.params.userId)),
);
router.get('/', async (req, res) => res.json(await roles.listRoles()));
router.post('/', async (req, res) => res.status(201).json(await roles.createRole(req.body)));
router.patch('/', async (req, res) => res.json(await roles.editRole(req.body)));
router.delete('/', async (req, res) => res.json(await roles.removeRole(req.body)));

router.get('/users/:userId/lectures', async (req, res) =>
    res.json(await access.listAccess(req.params.userId)),
);
router.post('/users/:userId/lectures', async (req, res) =>
    res.status(201).json(await access.grantAccess(req.params.userId, req.body, req.user.id)),
);
router.delete('/users/:userId/lectures/:lectureId', async (req, res) =>
    res.json(await access.revokeAccess(req.params.userId, req.params.lectureId)),
);

module.exports = router;
