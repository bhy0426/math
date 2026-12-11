const { createHash } = require('node:crypto');
const { Op } = require('sequelize');
const { sequelize, LoginAttempt } = require('../../models');

function positiveSetting(value, fallback) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 && number <= 86_400 ? number : fallback;
}

const attemptLimit = positiveSetting(process.env.LOGIN_ATTEMPT_LIMIT, 8);
const windowMs = 1000 * positiveSetting(process.env.LOGIN_ATTEMPT_WINDOW_SECONDS, 60);

function reserveLoginAttempt(userId, identifier) {
    const hash = (text) => createHash('sha256').update(text).digest('hex');
    // 미등록 식별자는 4,096개 주소로 제한한다. 기존 회원의 제한과는 분리한다.
    const keyHash =
        userId == null ? hash('unknown:' + hash(identifier).slice(0, 3)) : hash('user:' + userId);
    return sequelize.transaction(async (transaction) => {
        const expiresAt = new Date(Date.now() + windowMs);
        await LoginAttempt.bulkCreate([{ key_hash: keyHash, count: 0, expires_at: expiresAt }], {
            updateOnDuplicate: ['key_hash'],
            transaction,
        });
        const attempt = await LoginAttempt.findByPk(keyHash, { transaction });
        if (attempt.expires_at.getTime() <= Date.now()) {
            attempt.expires_at = new Date(Date.now() + windowMs);
            attempt.count = 0;
        }
        if (attempt.count >= attemptLimit) {
            const error = new Error('로그인 시도가 많습니다. 잠시 후 다시 시도하세요.');
            error.status = 429;
            error.retryAfterSeconds = Math.max(
                1,
                Math.ceil((attempt.expires_at - Date.now()) / 1000),
            );
            throw error;
        }
        attempt.count++;
        await attempt.save({ transaction });
        return { key_hash: keyHash, expires_at: attempt.expires_at, count: attempt.count };
    });
}

function finishLoginAttempt(attempt, succeeded) {
    if (succeeded) return LoginAttempt.destroy({ where: attempt });
    const { key_hash, expires_at } = attempt;
    return LoginAttempt.decrement('count', {
        where: { key_hash, expires_at, count: { [Op.gt]: 0 } },
    });
}

function removeExpiredLoginAttempts() {
    return LoginAttempt.destroy({ where: { expires_at: { [Op.lte]: new Date() } } });
}

module.exports = { reserveLoginAttempt, finishLoginAttempt, removeExpiredLoginAttempts };
