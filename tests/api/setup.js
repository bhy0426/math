// 기존 테스트 전용 DB를 재사용하고, 업로드는 매번 다른 임시 폴더에 격리한다.
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

require('../database-env'); // .env 연결 정보 + DB_NAME=mathsite_test
const testRoot = path.join(os.tmpdir(), 'mathsite-api-test-' + crypto.randomUUID());
Object.assign(process.env, {
    TEST_PASSWORD: crypto.randomBytes(24).toString('hex'),
    SESSION_SECRET: crypto.randomBytes(32).toString('hex'),
    DB_CONNECTION_LIMIT: '5',
    UPLOAD_DIR: path.join(testRoot, 'uploads'),
    PAGE_IMAGES_DIR: path.join(testRoot, 'page-media', 'images'),
    PAGE_LEGACY_MEDIA_DIR: path.join(testRoot, 'page-media', 'legacy'),
    // 작은 시험 영상(2428바이트)을 여러 조각으로 올려 보도록 조각 크기를 줄인다.
    VIDEO_CHUNK_BYTES: '1000',
    // 소셜 로그인은 실제 카카오·구글 대신 테스트 안의 가짜 응답으로 검사한다.
    KAKAO_REST_API_KEY: 'test-kakao-client',
    KAKAO_CLIENT_SECRET: 'test-kakao-secret',
    GOOGLE_CLIENT_ID: 'test-google-client',
    GOOGLE_CLIENT_SECRET: 'test-google-secret',
});
const { createTestDatabase } = require('../create-test-db');

exports.mochaHooks = {
    async beforeAll() {
        this.timeout(120000);
        await createTestDatabase();
        await require('./context').start();
    },
    async afterAll() {
        try {
            await require('./context').stop();
        } finally {
            await fs.rm(testRoot, { recursive: true, force: true });
        }
    },
};
