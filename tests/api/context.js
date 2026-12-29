// API 테스트 파일이 함께 쓰는 서버·로그인·예제 데이터 도구.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { client: httpClient, loginPath } = require('../http-client');
const { resetData: freshData } = require('../reset-data');

let server;
const base = () => `http://127.0.0.1:${server.address().port}`;

async function start() {
    const app = require('../../src/app');
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
}

async function stop() {
    if (server) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
    }
    await require('../../src/modules/streaming/video').waitForConversions();
    await require('../../src/models').sequelize.close();
}

// 쿠키를 보관하는 HTTP 요청 함수. request('GET', '/courses') 처럼 /api 뒤 주소를 쓴다.
const client = () => httpClient(base);

// 예제 계정(admin, student, viewer)으로 로그인한 요청 함수를 돌려준다.
async function login(username, password = process.env.TEST_PASSWORD, promoted = false) {
    const request = client();
    const response = await request('POST', loginPath(username, promoted), {
        identifier: username,
        password,
    });
    assert.equal(response.status, 200, response.json?.message);
    return request;
}

// 방금 만든 예제 계정으로 로그인하고, 회원과 강의 번호는 추가 조회 없이 그대로 사용한다.
async function classroomFixture() {
    const data = await freshData();
    const [admin, student, viewer] = await Promise.all([
        login('admin'),
        login('student'),
        login('viewer'),
    ]);
    return { ...data, admin, student, viewer };
}

const fixture = (name) => fs.readFile(path.join(__dirname, '..', 'fixtures', name));

module.exports = { start, stop, base, client, login, freshData, classroomFixture, fixture };
