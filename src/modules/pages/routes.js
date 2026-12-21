const router = require('express').Router();
const { requireManagementAccess } = require('../../middleware/authorize');
const service = require('./service');
const media = require('./media');

// 현재 원장님 편집 권한은 관리 권한을 가진 admin 역할이다.
function canEdit(req) {
    return req.user?.canManage && req.account.roleRecord.code === 'admin';
}

const editorOnly = [
    requireManagementAccess,
    (req, res, next) => {
        if (!canEdit(req))
            return res.status(403).json({ message: '원장님만 페이지를 편집할 수 있습니다.' });
        next();
    },
];

router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
router.get('/media', editorOnly, async (req, res) => res.json(await media.listImages(req.query)));
router.post('/media', editorOnly, media.receiveImage, async (req, res) =>
    res.status(201).json(await media.uploadImage(req.file, req.body)),
);
router.get('/media/:filename', async (req, res) => {
    const location = await media.imageFile(req.params.filename);
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=31536000, immutable',
    }).sendFile(location, { dotfiles: 'allow' }); // UUID 검사 후, .local 안의 사진만 전송한다.
});
router.get('/:slug/edit', editorOnly, async (req, res) =>
    res.json(await service.openEditor(req.params.slug)),
);
router.get('/:slug', async (req, res) =>
    res.json(
        await service.publicPage(req.params.slug, {
            userId: req.user?.id,
            editor: canEdit(req),
            preview: req.query.preview === '1',
        }),
    ),
);
router.put('/:slug', editorOnly, async (req, res) =>
    res.json(await service.savePage(req.params.slug, req.body)),
);

module.exports = router;
