const { createSocialService } = require('./social.service');
const { socialConfig } = require('./social.config');
const { createSocialRepository } = require('./social.repository');
const kakaoClient = require('./kakao.client');
const googleClient = require('./google.client');

// 카카오와 구글은 같은 로그인 흐름(createSocialService)을 쓴다.
// 공급자마다 다른 것은 설정(social.config.js)과 외부 API 통신(*.client.js)뿐이다.
function createProviderService(name, client) {
    const getConfig = () => socialConfig(name);
    return createSocialService(name, getConfig, client, createSocialRepository(name));
}

module.exports = {
    kakao: createProviderService('kakao', kakaoClient),
    google: createProviderService('google', googleClient),
};
