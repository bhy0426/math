const { after, before, beforeEach, describe, it } = require('mocha');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const path = require('node:path');
require('./database-env');
process.env.TEST_PASSWORD = randomUUID();
process.env.SESSION_SECRET = randomUUID();
process.env.DB_CONNECTION_LIMIT = '4';
process.env.UPLOAD_DIR = path.resolve('.local/test-notification-uploads');

const { Board, Notification, User, sequelize } = require('../src/models');
const app = require('../src/app');
const { client } = require('./http-client');
const { resetData } = require('./reset-data');

describe('공지 알림 발송과 개인 알림함', () => {
    const url = '/notifications';
    const readPath = (id) => url + '/' + id + '/read';
    let server, guest, admin, student, viewer, recipient, board;
    const base = () => 'http://127.0.0.1:' + server.address().port;

    async function login(identifier) {
        const request = client(base);
        const response = await request('POST', '/auth/login', {
            identifier,
            password: process.env.TEST_PASSWORD,
        });
        assert.equal(response.status, 200);
        return request;
    }

    before(async () => {
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        guest = client(base);
    });

    beforeEach(async () => {
        await resetData();
        admin = await login('admin');
        student = await login('student');
        viewer = await login('viewer');
        recipient = await User.findOne({ where: { username: 'student' } });
        board = await Board.findOne();
    });

    after(async () => {
        if (server) {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        }
        await sequelize.close();
    });

    function addUser(status, roleId = recipient.role_id) {
        return User.create({
            nickname: '시험 회원 ' + randomUUID(),
            password_hash: recipient.password_hash,
            role_id: roleId,
            status,
        });
    }

    async function send(boardId) {
        const response = await admin('POST', url, { boardId });
        assert.equal(response.status, 200);
        assert.equal(typeof response.json.message, 'string');
        return response.json.sentCount;
    }

    async function inbox(request, query = '') {
        const response = await request('GET', url + query);
        assert.equal(response.status, 200);
        assert.match(response.headers.get('cache-control'), /no-store/);
        return response.json;
    }

    async function unread(request) {
        const response = await request('GET', url + '/unread-count');
        assert.equal(response.status, 200);
        return response.json.unreadCount;
    }

    async function changeAll(request, method) {
        const suffix = method === 'PATCH' ? '/read-all' : '/read';
        const response = await request(method, url + suffix);
        assert.equal(response.status, 200);
        assert.equal(typeof response.json.message, 'string');
        return response.json.changedCount;
    }

    it('여섯 API는 로그인이 필요하고 발송은 관리자에게만 허용한다', async () => {
        for (const [method, path, body] of [
            ['GET', url],
            ['GET', url + '/unread-count'],
            ['PATCH', url + '/read-all'],
            ['PATCH', readPath(1)],
            ['DELETE', url + '/read'],
            ['POST', url, { boardId: board.id }],
        ])
            assert.equal((await guest(method, path, body)).status, 401);
        assert.equal((await student('POST', url, { boardId: board.id })).status, 403);
        for (const boardId of [undefined, 0, 'abc', [board.id]])
            assert.equal((await admin('POST', url, { boardId })).status, 400);
        assert.equal((await admin('POST', url, { boardId: board.id + 1 })).status, 404);
        assert.equal((await student('PATCH', readPath(0))).status, 400);
        assert.equal((await student('PATCH', readPath(1))).status, 404);
        assert.equal(await Notification.count(), 0);
    });

    it('같은 공지를 동시에 보내도 발신자 외 활성 회원마다 한 건만 저장한다', async () => {
        const sender = await User.findByPk(board.author_id);
        const manager = await addUser('active', sender.role_id);
        const pending = await addUser('pending');
        await addUser('suspended');
        const results = await Promise.all([send(board.id), send(board.id)]);
        assert.deepEqual(results.sort(), [0, 3]);
        assert.equal(await Notification.count(), 3);
        assert.equal(await unread(admin), 0);
        assert.equal(await unread(student), 1);
        assert.equal(await unread(viewer), 1);
        assert.equal(await Notification.count({ where: { user_id: manager.id } }), 1);
        await assert.rejects(Notification.create({ user_id: recipient.id, board_id: board.id }), {
            name: 'SequelizeUniqueConstraintError',
        });

        await pending.update({ status: 'active' });
        const newcomer = await addUser('active');
        assert.equal(await send(board.id), 2);
        for (const user of [pending, newcomer])
            assert.equal(await Notification.count({ where: { user_id: user.id } }), 1);
        assert.equal(await send(board.id), 0);
    });

    it('내 알림만 최신순으로 나누고 공지 본문과 회원 정보는 제외한다', async () => {
        await Board.bulkCreate(
            Array.from({ length: 21 }, (_, i) => ({ title: '시험 공지 ' + i, content: '본문' })),
        );
        const boards = await Board.findAll({
            attributes: ['id', 'title'],
            order: [['id', 'DESC']],
            limit: 21,
            raw: true,
        });
        await Notification.bulkCreate(
            boards.toReversed().map(({ id }) => ({ user_id: recipient.id, board_id: id })),
        );
        assert.equal(await unread(student), 21);
        assert.equal(await unread(viewer), 0);
        const first = await inbox(student);
        assert.deepEqual(first.pagination, { page: 1, limit: 20, count: 20, hasNext: true });
        assert.deepEqual(
            first.notifications.map((item) => item.board),
            boards.slice(0, 20),
        );
        const latest = first.notifications[0];
        assert.deepEqual(Object.keys(latest).sort(), [
            'board',
            'board_id',
            'created_at',
            'id',
            'read_at',
        ]);
        assert.equal(latest.board_id, boards[0].id);
        assert.equal(latest.read_at, null);
        assert.ok(Number.isFinite(Date.parse(latest.created_at)));
        const preview = await inbox(student, '?page=1&limit=5');
        assert.deepEqual(preview.pagination, { page: 1, limit: 5, count: 5, hasNext: true });
        assert.deepEqual(preview.notifications, first.notifications.slice(0, 5));
        const last = await inbox(student, '?page=5&limit=5');
        assert.deepEqual(last.pagination, { page: 5, limit: 5, count: 1, hasNext: false });
        assert.deepEqual(
            last.notifications.map((item) => item.board),
            boards.slice(20),
        );
        assert.deepEqual((await inbox(viewer, '?page=1&limit=5')).notifications, []);
        for (const query of ['?page=0', '?limit=101', '?page=1000002'])
            assert.equal((await student('GET', url + query)).status, 400);
    });

    it('본인만 읽을 수 있고 반복해서 읽어도 최초 읽음 시점과 공지 번호를 유지한다', async () => {
        await send(board.id);
        const [item] = (await inbox(student)).notifications;
        for (const other of [viewer, admin])
            assert.equal((await other('PATCH', readPath(item.id))).status, 404);
        assert.equal(await unread(student), 1);
        const result = await student('PATCH', readPath(item.id));
        assert.equal(result.status, 200);
        assert.equal(result.json.boardId, board.id);
        assert.equal(typeof result.json.message, 'string');
        assert.equal(await unread(student), 0);
        assert.equal(await unread(viewer), 1);
        assert.ok((await Notification.findByPk(item.id)).read_at);

        // 초 단위로 저장하는 DB에서도 재요청이 읽은 시간을 덮어쓰면 드러나게 한다.
        const earlier = new Date('2026-01-01T00:00:00Z');
        await Notification.update({ read_at: earlier }, { where: { id: item.id } });
        const again = await student('PATCH', readPath(item.id));
        assert.equal(again.status, 200);
        assert.equal(again.json.boardId, board.id);
        assert.equal((await Notification.findByPk(item.id)).read_at.getTime(), earlier.getTime());
    });

    it('읽은 알림만 지우며 전체 읽기·삭제는 다른 사람과 이미 처리된 행에 영향을 주지 않는다', async () => {
        await send(board.id);
        for (const title of ['두 번째', '세 번째']) {
            const extra = await Board.create({ title, content: '본문' });
            await send(extra.id);
        }
        const [item] = (await inbox(student)).notifications;
        assert.equal((await student('PATCH', readPath(item.id))).status, 200);
        assert.equal(await changeAll(viewer, 'PATCH'), 3);
        assert.equal(await changeAll(student, 'DELETE'), 1);
        assert.equal(await changeAll(student, 'DELETE'), 0);
        assert.equal(await unread(student), 2);
        assert.equal((await inbox(student)).notifications.length, 2);
        assert.equal((await student('PATCH', readPath(item.id))).status, 404);
        assert.ok((await Notification.findByPk(item.id)).deleted_at);
        assert.equal(await send(item.board_id), 0);
        assert.equal(await changeAll(student, 'PATCH'), 2);
        assert.equal(await changeAll(student, 'PATCH'), 0);
        assert.equal(await unread(student), 0);
        assert.equal(await changeAll(student, 'DELETE'), 2);
        assert.deepEqual((await inbox(student)).notifications, []);
        assert.equal((await inbox(viewer)).notifications.length, 3);
        assert.equal(await Notification.count(), 6);
    });

    it('회원·공지 삭제 시 연결된 알림만 정리하고 사라진 대상에는 새 행을 만들 수 없다', async () => {
        const extra = await addUser('active');
        await send(board.id);
        const [item] = (await inbox(student)).notifications;
        await extra.destroy();
        assert.equal(await Notification.count(), 2);
        await assert.rejects(Notification.create({ user_id: extra.id, board_id: board.id }), {
            name: 'SequelizeForeignKeyConstraintError',
        });
        assert.equal((await admin('DELETE', '/boards/' + board.id)).status, 200);
        assert.equal(await Notification.count(), 0);
        assert.equal(await unread(student), 0);
        assert.equal((await student('PATCH', readPath(item.id))).status, 404);
        await assert.rejects(Notification.create({ user_id: recipient.id, board_id: board.id }), {
            name: 'SequelizeForeignKeyConstraintError',
        });
    });
});
