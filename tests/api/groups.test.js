// 회원 그룹 API: /api/manager/groups
const assert = require('node:assert/strict');
const { describe, it, before } = require('mocha');
const { client, classroomFixture } = require('./context');
const { Group, GroupMember } = require('../../src/models');

describe('Groups API (/api/manager/groups)', () => {
    const path = '/manager/groups';
    let admin, student, viewer, studentId, viewerId, adminId, courseId, lectures;
    before(async () => {
        ({ admin, student, viewer, studentId, viewerId, adminId, courseId, lectures } =
            await classroomFixture());
    });

    async function createGroup(name, memberId) {
        const group = await Group.create({ name });
        if (memberId) await GroupMember.create({ group_id: group.id, user_id: memberId });
        return path + '/' + group.id;
    }

    async function getGroup(groupUrl) {
        const response = await admin('GET', path);
        assert.equal(response.status, 200);
        return response.json.groups.find((row) => path + '/' + row.id === groupUrl);
    }

    it('그룹 API는 비로그인 401, 학생 403', async () => {
        for (const [request, status] of [
            [client(), 401],
            [student, 403],
        ]) {
            for (const [method, suffix] of [
                ['GET', ''],
                ['POST', ''],
                ['PATCH', '/1'],
                ['DELETE', '/1'],
                ['PATCH', '/1/members'],
                ['POST', '/1/access'],
            ])
                assert.equal(
                    (await request(method, path + suffix, method === 'GET' ? undefined : {}))
                        .status,
                    status,
                );
        }
    });

    it('POST /manager/groups — 그룹 만들기, 빈 이름·중복 이름 거절', async () => {
        const created = await admin('POST', path, { name: '월요일반' });
        assert.equal(created.status, 201, created.json?.message);
        assert.equal(created.json.group.name, '월요일반');
        assert.ok(created.json.group.id);
        assert.equal((await admin('POST', path, { name: '   ' })).status, 400);
        assert.equal((await admin('POST', path, { name: '월요일반' })).status, 409);
    });

    it('PATCH /manager/groups/:groupId — 그룹 이름 변경', async () => {
        const groupUrl = await createGroup('수요일반');
        const renamed = await admin('PATCH', groupUrl, { name: '중급반' });
        assert.equal(renamed.status, 200, renamed.json?.message);
        assert.equal((await getGroup(groupUrl)).name, '중급반');
        assert.equal((await admin('PATCH', path + '/999999', { name: '없음' })).status, 404);
    });

    it('PATCH /manager/groups/:groupId/members — 학생 추가·제외, 관리자는 추가 불가', async () => {
        const groupUrl = await createGroup('금요일반');
        const added = await admin('PATCH', groupUrl + '/members', {
            addUserIds: [studentId, viewerId],
        });
        assert.equal(added.status, 200, added.json?.message);
        const removed = await admin('PATCH', groupUrl + '/members', { removeUserIds: [viewerId] });
        assert.equal(removed.status, 200);
        assert.equal(
            (await admin('PATCH', groupUrl + '/members', { addUserIds: [adminId] })).status,
            409,
        );
        assert.deepEqual((await getGroup(groupUrl)).memberIds, [studentId]);
    });

    it('GET /manager/groups — 그룹 목록과 소속 학생', async () => {
        const groupUrl = await createGroup('초급반', studentId);
        const group = await getGroup(groupUrl);
        assert.equal(group.name, '초급반');
        assert.deepEqual(group.memberIds, [studentId]);
    });

    it('POST /manager/groups/:groupId/access — 그룹 학생에게 강의 권한 일괄 부여·회수', async () => {
        const groupUrl = await createGroup('심화반', studentId);
        const info = `/courses/${courseId}/lectures/${lectures[1]}?info=1`;
        assert.equal((await student('GET', info)).status, 403);
        const target = { userIds: [studentId], lectureIds: [lectures[1]], action: 'grant' };
        const grant = await admin('POST', groupUrl + '/access', target);
        assert.equal(grant.status, 200, grant.json?.message);
        assert.equal(grant.json.studentCount, 1);
        assert.equal(grant.json.lectureCount, 1);
        assert.equal((await student('GET', info)).status, 200);
        assert.equal((await viewer('GET', info)).status, 403);

        const revoke = await admin('POST', groupUrl + '/access', { ...target, action: 'revoke' });
        assert.equal(revoke.status, 200);
        assert.equal((await student('GET', info)).status, 403);

        // 두 학생과 두 강의를 함께 선택한다. 학생의 기존 1강 권한은 중복되지 않는다.
        const added = await admin('PATCH', groupUrl + '/members', { addUserIds: [viewerId] });
        assert.equal(added.status, 200);
        const batch = await admin('POST', groupUrl + '/access', {
            userIds: [studentId, viewerId],
            lectureIds: lectures,
            action: 'grant',
        });
        assert.equal(batch.status, 200, batch.json?.message);
        for (const userId of [studentId, viewerId]) {
            const result = await admin('GET', `/manager/users/${userId}/lectures`);
            assert.deepEqual(
                result.json.access.map((item) => item.lecture_id),
                lectures,
            );
        }
        assert.equal(
            (await admin('POST', groupUrl + '/access', { ...target, action: 'unknown' })).status,
            400,
        );
    });

    it('DELETE /manager/groups/:groupId — 그룹 삭제', async () => {
        const groupUrl = await createGroup('삭제할 반', studentId);
        assert.equal((await admin('DELETE', groupUrl)).status, 200);
        assert.equal((await admin('PATCH', groupUrl, { name: '삭제됨' })).status, 404);
        assert.equal(await getGroup(groupUrl), undefined);
    });
});
