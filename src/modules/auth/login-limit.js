const attempts = new Map();
const attemptLimit = 8;
const windowMs = 60_000;
const maxIdentifiers = 4_000;
let nextCleanup = 0;

function loginIdentifier(body) {
    const value = body.identifier ?? body.email;
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function limitPasswordLogin(req, res, next) {
    const now = Date.now();
    if (now >= nextCleanup) {
        for (const [key, attempt] of attempts) {
            if (attempt.expiresAt <= now) attempts.delete(key);
        }
        nextCleanup = now + windowMs;
    }
    const identifier = loginIdentifier(req.body);
    const key = identifier.slice(0, 254);
    let attempt = attempts.get(key);
    if (!attempt || attempt.expiresAt <= now) {
        if (!attempt && attempts.size >= maxIdentifiers)
            return tooManyAttempts(res, nextCleanup - now);
        attempt = { count: 0, expiresAt: now + windowMs };
        attempts.set(key, attempt);
    }
    if (attempt.count >= attemptLimit) return tooManyAttempts(res, attempt.expiresAt - now);
    attempt.count++;
    res.once('finish', () => {
        if (attempts.get(key) !== attempt) return;
        if (res.statusCode < 300) attempts.delete(key);
        else if (res.statusCode >= 500) attempt.count--;
    });
    next();
}

function tooManyAttempts(res, remainingMs) {
    return res
        .set('Retry-After', String(Math.max(1, Math.ceil(remainingMs / 1000))))
        .status(429)
        .json({ message: '로그인 시도가 많습니다. 잠시 후 다시 시도하세요.' });
}

module.exports = { limitPasswordLogin, loginIdentifier };
