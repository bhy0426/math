const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

// 공유 개발 DB를 초기화하지 않도록 테스트는 로컬 DB만 사용한다.
dotenv.config({ quiet: true });
const localEnv = path.resolve('.env.local');
if (fs.existsSync(localEnv)) {
    // 팀 PC·NAS: 테스트 전용 계정과 업로드 폴더를 .env.local에서 읽는다.
    dotenv.config({ path: localEnv, override: true, quiet: true });
} else {
    // 제출본(교수님 PC): .env의 로컬 DB 접속 정보를 그대로 쓴다.
    // DB 이름은 아래에서 mathsite_test로 바꾸므로 사이트 DB는 건드리지 않는다.
    // 업로드 파일도 사이트 폴더(.local/uploads)와 섞이지 않게 테스트 전용 폴더를 쓴다.
    process.env.UPLOAD_DIR = '.local/test-uploads';
}
if (!['127.0.0.1', 'localhost'].includes(process.env.DB_HOST))
    throw new Error('테스트 DB는 로컬 주소만 허용합니다.');
process.env.DB_NAME = 'mathsite_test';
process.env.DB_SSL = 'false';
process.env.MAIL_TRANSPORT = 'file';
// 시험마다 전용 경로에서 시작해 운영 서버의 발신 계정을 사용하지 않는다.
process.env.MAIL_SETTINGS_FILE = path.join(
    require('node:os').tmpdir(),
    'mathsite-mail-test-' + require('node:crypto').randomUUID() + '.json',
);
// 테스트 스키마에서 운영자용 초기 계정 설정을 사용하지 않는다.
// delete가 아니라 빈 값으로 둔다. src/database.js가 .env를 다시 읽을 때
// dotenv는 없는 값만 채우므로, 지우면 .env의 ADMIN_PASSWORD 등이 되살아난다.
process.env.ADMIN_PASSWORD = '';
process.env.MASTER_USER_ID = '';
process.env.HLS_DIR = '';
// 보관 중인 자체 스트리밍 모듈도 계속 검사한다. 꺼진 상태는 tests/youtube.test.js에서 검사한다.
process.env.STREAMING_ENABLED = 'true';
process.env.DB_SSL_CA = '';
