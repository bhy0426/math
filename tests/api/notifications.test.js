// 알림·쪽지 API: /api/notifications
const assert = require('node:assert/strict');
const { describe, it, before, afterEach } = require('mocha');
const { client, classroomFixture } = require('./context');
const { Group, GroupMember, Message, Notification, Role, User } = require('../../src/models');

describe('Notifications API (/api/notifications)', () => {
    const url = '/notifications';
    const note = { title: '보충 수업', content: '수업 시간은 오후 3시입니다.' };
    let admin, student, viewer, studentUser, board;
    before(async () => {
        const classroom = await classroomFixture();
        ({ admin, student, viewer, board } = classroom);
        studentUser = await User.findByPk(classroom.studentId);
    });

    const unread = async (request) =>
        (await request('GET', url + '/unread-count')).json.unreadCount;

    // 예제 계정의 로그인은 유지하고, 각 테스트가 추가한 알림·반·임시 회원만 정리한다.
    afterEach(async () => {
        await Notification.destroy({ where: {} });
        await Message.destroy({ where: {} });
        await Group.destroy({ where: {} });
        await User.destroy({ where: { username: null } });
    });

    async function sendNotice() {
        const sent = await admin('POST', url, { boardId: board.id });
        assert.equal(sent.status, 200, sent.json?.message);
        assert.equal(sent.json.sentCount, 2);
    }

    async function sendNoticeAndMessage() {
        await sendNotice();
        const sent = await admin('POST', url + '/messages', { ...note, audience: 'all' });
        assert.equal(sent.status, 200, sent.json?.message);
        assert.equal(sent.json.sentCount, 2);
    }

    it('알림 API는 로그인이 필요하고 발송은 관리자만 할 수 있다', async () => {
        const guest = client();
        for (const [method, path] of [
            ['GET', url],
            ['GET', url + '/unread-count'],
            ['PATCH', url + '/read-all'],
            ['DELETE', url + '/read'],
        ])
            assert.equal((await guest(method, path)).status, 401);
        assert.equal((await student('POST', url, { boardId: board.id })).status, 403);
        assert.equal((await student('POST', url + '/messages', note)).status, 403);
    });

    it('POST /notifications — 공지를 활성 회원에게 알림으로 보낸다', async () => {
        assert.equal((await admin('POST', url, { boardId: 999999 })).status, 404);
        await sendNotice();
        // 같은 공지를 다시 보내도 중복 알림은 만들지 않는다.
        assert.equal((await admin('POST', url, { boardId: board.id })).json.sentCount, 0);
    });

    it('GET /notifications/unread-count — 읽지 않은 알림 수', async () => {
        await sendNotice();
        const response = await student('GET', url + '/unread-count');
        assert.equal(response.status, 200);
        assert.equal(response.json.unreadCount, 1);
        assert.equal(await unread(admin), 0);
    });

    it('GET /notifications — 내 알림 목록', async () => {
        await sendNotice();
        const response = await student('GET', url);
        assert.equal(response.status, 200);
        assert.match(response.headers.get('cache-control'), /no-store/);
        assert.equal(response.json.notifications.length, 1);
        assert.equal(response.json.notifications[0].board_id, board.id);
    });

    it('POST /notifications/messages — 학생·그룹에게 쪽지 보내기', async () => {
        const toStudent = await admin('POST', url + '/messages', {
            ...note,
            audience: 'students',
            userIds: [studentUser.id],
        });
        assert.equal(toStudent.status, 200, toStudent.json?.message);
        assert.equal(toStudent.json.sentCount, 1);
        assert.equal(
            (await admin('POST', url + '/messages', { ...note, audience: 'students', userIds: [] }))
                .status,
            400,
        );
        const toAll = await admin('POST', url + '/messages', { ...note, audience: 'all' });
        assert.equal(toAll.json.sentCount, 2);
    });

    it('[core] POST /notifications/messages — 관리자만 그룹 쪽지를 보내고 중복 수신을 막는다', async () => {
        const adminRole = await Role.findOne({ where: { code: 'admin' } });
        const first = await Group.create({ name: '첫 반' });
        const second = await Group.create({ name: '둘째 반' });
        const third = await Group.create({ name: '셋째 반' });
        const addUser = (name, status, roleId = studentUser.role_id) =>
            User.create({
                nickname: name,
                password_hash: studentUser.password_hash,
                role_id: roleId,
                status,
            });
        const suspended = await addUser('정지 학생', 'suspended');
        const extra = await addUser('추가 학생', 'active');
        const manager = await addUser('보조 관리자', 'active', adminRole.id);
        await GroupMember.bulkCreate([
            { group_id: first.id, user_id: studentUser.id },
            { group_id: first.id, user_id: suspended.id },
            { group_id: second.id, user_id: studentUser.id },
            { group_id: second.id, user_id: extra.id },
            { group_id: second.id, user_id: manager.id },
            { group_id: third.id, user_id: suspended.id },
            { group_id: third.id, user_id: manager.id },
        ]);
        const messages = url + '/messages';
        const groups = { ...note, title: '그룹 쪽지', audience: 'groups' };
        const before = await Message.count();
        assert.equal(
            (await admin('POST', messages, { ...groups, groupIds: [first.id, third.id + 1] }))
                .status,
            404,
        );
        assert.equal(
            (await admin('POST', messages, { ...groups, groupIds: [third.id] })).status,
            400,
        );
        assert.equal(await Message.count(), before);

        const target = { ...groups, groupIds: [first.id, second.id] };
        assert.equal((await student('POST', messages, target)).status, 403);
        const sent = await admin('POST', messages, target);
        assert.equal(sent.status, 200);
        assert.equal(sent.json.sentCount, 2);

        const saved = await Message.findOne({ where: { title: '그룹 쪽지' } });
        const inboxes = await Notification.findAll({ where: { message_id: saved.id } });
        assert.deepEqual(
            inboxes.map((row) => row.user_id).sort(),
            [studentUser.id, extra.id].sort(),
        );
        assert.ok(inboxes.every((row) => row.read_at === null));
    });

    it('PATCH /notifications/:notificationId/read — 알림 하나 읽음 처리', async () => {
        await sendNoticeAndMessage();
        const [item] = (await viewer('GET', url)).json.notifications;
        const before = await unread(viewer);
        assert.equal(before, 2);
        const response = await viewer('PATCH', `${url}/${item.id}/read`);
        assert.equal(response.status, 200, response.json?.message);
        assert.equal(await unread(viewer), before - 1);
        // 다른 회원의 알림은 읽음 처리할 수 없다.
        assert.equal((await student('PATCH', `${url}/${item.id}/read`)).status, 404);
        assert.equal((await student('PATCH', `${url}/0/read`)).status, 400);
    });

    it('PATCH /notifications/read-all — 모두 읽음 처리', async () => {
        await sendNoticeAndMessage();
        const before = await unread(student);
        assert.equal(before, 2);
        const response = await student('PATCH', url + '/read-all');
        assert.equal(response.status, 200);
        assert.equal(response.json.changedCount, before);
        assert.equal(await unread(student), 0);
    });

    it('DELETE /notifications/read — 읽은 알림 지우기', async () => {
        await sendNoticeAndMessage();
        assert.equal((await student('PATCH', url + '/read-all')).status, 200);
        const total = (await student('GET', url)).json.notifications.length;
        assert.equal(total, 2);
        const response = await student('DELETE', url + '/read');
        assert.equal(response.status, 200);
        assert.equal(response.json.changedCount, total);
        assert.equal((await student('GET', url)).json.notifications.length, 0);
        assert.ok((await viewer('GET', url)).json.notifications.length > 0);
    });
});
