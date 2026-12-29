const router = require('express').Router();
const service = require('./service');
const signup = require('./register.service');
const { clearLoginCookie } = require('./session');
const { publicUser } = require('../user/account');

router.use((req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    next();
});

router.get('/status', async (req, res) =>
    res.json(service.status(req.account ? await publicUser(req.account) : null)),
);
router.get('/fields', async (req, res) => res.json(await service.publicConfiguration()));
router.post('/register/check', async (req, res) =>
    res.json(await signup.checkAvailability(req.body)),
);
router.post('/login', async (req, res) => res.json(await service.login(req, req.body)));
router.post('/admin/login', async (req, res) => res.json(await service.login(req, req.body, true)));
router.post('/logout', async (req, res) => {
    const result = await service.logout(req);
    clearLoginCookie(req, res);
    res.json(result);
});
router.get('/reset/status', async (req, res) => res.json(await service.recoveryStatus(req)));
router.post('/reset', async (req, res) => res.json(await service.reset(req.body, req)));

module.exports = router;
