const { createSocialService } = require('./social.service');
const { socialConfig } = require('./social.config');
const { createSocialRepository } = require('./social.repository');

// 공급자별 차이는 설정(social.config.js)과 외부 API 통신(*.client.js)뿐이다.
const clients = {
    kakao: require('./kakao.client'),
    google: require('./google.client'),
};

module.exports = Object.fromEntries(
    Object.entries(clients).map(([name, client]) => [
        name,
        createSocialService(name, () => socialConfig(name), client, createSocialRepository(name)),
    ]),
);
