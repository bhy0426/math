const router = require('express').Router();
const { requireLogin } = require('../../middleware/authorize');
const service = require('./service');
const { publicUser } = require('./account');

router.use(requireLogin);
router.get('/', async (req, res) => res.json({ user: await publicUser(req.account) }));
router.patch('/', async (req, res) => res.json(await service.edit(req.user.id, req.body)));

module.exports = router;
