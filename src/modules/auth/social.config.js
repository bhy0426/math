const crypto = require('node:crypto');

// 키는 서버의 .env에서만 읽는다. 브라우저에는 설정 여부만 알려준다.
const ENV_NAMES = {
    kakao: {
        clientId: 'KAKAO_REST_API_KEY',
        clientSecret: 'KAKAO_CLIENT_SECRET',
        redirectUri: 'KAKAO_REDIRECT_URI',
    },
    google: {
        clientId: 'GOOGLE_CLIENT_ID',
        clientSecret: 'GOOGLE_CLIENT_SECRET',
        redirectUri: 'GOOGLE_REDIRECT_URI',
    },
};

function socialConfig(provider) {
    const names = ENV_NAMES[provider];
    const clientId = process.env[names.clientId]?.trim();
    const clientSecret = process.env[names.clientSecret]?.trim();
    const redirectUri = process.env[names.redirectUri]?.trim();
    let callback;
    try {
        callback = new URL(redirectUri);
    } catch {
        /* 미설정 상태 */
    }
    const configured = Boolean(
        clientId &&
        clientSecret &&
        callback &&
        ['http:', 'https:'].includes(callback.protocol) &&
        !callback.username &&
        !callback.password &&
        callback.pathname === `/auth/${provider}/callback` &&
        !callback.search &&
        !callback.hash,
    );
    return {
        clientId,
        clientSecret,
        redirectUri,
        configured,
        appKeyHash: clientId ? crypto.createHash('sha256').update(clientId).digest('hex') : null,
    };
}

const kakaoConfig = () => socialConfig('kakao');
const googleConfig = () => socialConfig('google');

module.exports = { socialConfig, kakaoConfig, googleConfig };
