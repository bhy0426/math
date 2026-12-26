// tests 폴더의 *.test.js를 한 파일씩 차례로 실행한다. (npm run test:regression)
// 파일마다 환경변수와 DB 연결이 다르므로 한꺼번에 실행하지 않는다.
// tests/api 폴더의 라우터별 테스트는 npm run test-api가 맡는다.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const mocha = require.resolve('mocha/bin/mocha.js');
const files = fs
    .readdirSync(__dirname)
    .filter((name) => name.endsWith('.test.js'))
    .sort();

for (const name of files) {
    console.log(`\n=== ${name}`);
    const file = path.join(__dirname, name);
    const result = spawnSync(process.execPath, [mocha, '--timeout', '60000', file], {
        stdio: 'inherit',
    });
    // 실패한 파일이 있으면 거기서 멈추고, npm과 CI에도 실패로 알린다.
    if (result.status !== 0) {
        console.error(`실패: ${name}`);
        process.exit(1);
    }
}
console.log(`\n회귀 테스트 ${files.length}개 파일 모두 통과`);
