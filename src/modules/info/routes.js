const router = require('express').Router();
const { requireLogin, requireManagementAccess } = require('../../middleware/authorize');
const service = require('./service');

router.use(requireLogin);
router.get('/qna', async (req, res) => res.json(await service.list(req.user, req.query)));
router.post('/qna', async (req, res) =>
    res.status(201).json(await service.create(req.body, req.user)),
);
router.get('/qna/:questionId', async (req, res) =>
    res.json(await service.detail(req.params.questionId, req.user)),
);
router.patch('/qna/:questionId', async (req, res) =>
    res.json(await service.edit(req.params.questionId, req.body, req.user)),
);
router.delete('/qna/:questionId', async (req, res) =>
    res.json(await service.remove(req.params.questionId, req.user)),
);
router.post('/qna/:questionId/answer', requireManagementAccess, async (req, res) =>
    res.status(201).json(await service.createAnswer(req.params.questionId, req.body, req.user)),
);
router.patch('/qna/:questionId/answer', requireManagementAccess, async (req, res) =>
    res.json(await service.editAnswer(req.params.questionId, req.body, req.user)),
);
router.delete('/qna/:questionId/answer', requireManagementAccess, async (req, res) =>
    res.json(await service.removeAnswer(req.params.questionId, req.user)),
);

module.exports = router;
