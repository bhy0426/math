function requireLogin(req, res, next) {
    if (!req.user) return res.status(401).json({ message: '로그인이 필요합니다.' });
    next();
}

function requireManagementAccess(req, res, next) {
    if (!req.user) return res.status(401).json({ message: '로그인이 필요합니다.' });
    if (!req.user.canManage)
        return res.status(403).json({ message: '관리자만 사용할 수 있습니다.' });
    next();
}

module.exports = { requireLogin, requireManagementAccess };
