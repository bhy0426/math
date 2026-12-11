const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { fail } = require('../../shared/helpers');
const pbkdf2 = promisify(crypto.pbkdf2);
const scrypt = promisify(crypto.scrypt);
const minimumIterations = 600_000;
const maximumIterations = 2_000_000;
const configuredIterations = Number(process.env.PASSWORD_PBKDF2_ITERATIONS);
const usableIterations = (rounds) =>
    Number.isInteger(rounds) && rounds >= minimumIterations && rounds <= maximumIterations;
const ITERATIONS = usableIterations(configuredIterations)
    ? configuredIterations
    : minimumIterations;

async function hashPassword(password, { legacyUpgrade = false } = {}) {
    // 과거 짧은 비밀번호의 로그인 검증을 통과한 경우에만 저장 형식을 갱신한다.
    if (
        typeof password !== 'string' ||
        password.length < (legacyUpgrade ? 1 : 8) ||
        password.length > 128
    )
        fail(400, '비밀번호는 8~128자여야 합니다.');
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await pbkdf2(password, salt, ITERATIONS, 32, 'sha256');
    return `pbkdf2$sha256$${ITERATIONS}$${salt}$${hash.toString('hex')}`;
}

function needsRehash(saved) {
    const digest = readPasswordDigest(saved);
    return !digest || digest.rounds < ITERATIONS;
}

// 검증과 로그인 수단 확인에 같은 저장 형식을 사용한다.
function readPasswordDigest(saved) {
    if (typeof saved !== 'string') return null;
    if (saved.startsWith('pbkdf2$')) {
        const [algorithm, digest, rounds, salt, hash] = saved.split('$');
        if (
            algorithm !== 'pbkdf2' ||
            digest !== 'sha256' ||
            !usableIterations(Number(rounds)) ||
            !/^[a-f0-9]{32}$/.test(salt || '') ||
            !/^[a-f0-9]{64}$/.test(hash || '')
        )
            return null;
        return { salt, hash, rounds: Number(rounds) };
    }
    const [salt, hash] = saved.split(':');
    if (!/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(hash || '')) return null;
    return { salt, hash, rounds: 0 };
}

function hasPasswordDigest(saved) {
    return readPasswordDigest(saved) !== null;
}

async function verifyPassword(password, saved) {
    if (typeof password !== 'string' || password.length > 128) return false;
    const digest = readPasswordDigest(saved);
    if (!digest) return false;
    const expected = Buffer.from(digest.hash, 'hex');
    const actual = digest.rounds
        ? await pbkdf2(password, digest.salt, digest.rounds, expected.length, 'sha256')
        : await scrypt(password, digest.salt, expected.length);
    return crypto.timingSafeEqual(actual, expected);
}

module.exports = { hashPassword, verifyPassword, needsRehash, hasPasswordDigest, ITERATIONS };
