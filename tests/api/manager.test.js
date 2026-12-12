// 관리자 API: /api/manager (회원·역할·개별 시청 권한·회원 항목 설정·소셜 키)
// 그룹 API(/api/manager/groups)는 groups.test.js에서 검사한다.
const assert = require('node:assert/strict');
const { describe, it, before, afterEach } = require('mocha');
const { client, login, classroomFixture } = require('./context');
const { LectureAccess, Role, User } = require('../../src/models');

describe('Manager API (/api/manager)', () => {
    let admin, student, viewer, adminId, studentId, viewerId, lectures, courseId;
    before(async () => {
        ({ admin, student, viewer, adminId, studentId, viewerId, lectures, courseId } =
            await classroomFixture());
    });

    it('관리자 API는 비로그인 401, 학생 403', async () => {
        for (const [request, status] of [
            [client(), 401],
            [student, 403],
        ]) {
            for (const url of ['/manager', '/manager/users', '/manager/member-fields'])
                assert.equal((await request('GET', url)).status, status, url);
            assert.equal(
                (await request('POST', '/manager', { code: 'x', name: 'x' })).status,
                status,
            );
        }
    });

    describe('회원 관리 /manager/users', () => {
        it('GET /manager/users — 회원 목록과 페이지 나누기', async () => {
            const all = await admin('GET', '/manager/users');
            assert.equal(all.status, 200);
            assert.deepEqual(all.json.users.map((user) => user.username).sort(), [
                'admin',
                'student',
                'viewer',
            ]);
            const page = await admin('GET', '/manager/users?page=2&limit=1');
            assert.equal(page.status, 200);
            assert.deepEqual(page.json.users, all.json.users.slice(1, 2));
            assert.equal(page.json.pagination.hasNext, true);
            assert.equal((await admin('GET', '/manager/users?limit=101')).status, 400);
        });

        it('GET /manager/users/:userId — 회원 한 명 조회, 없는 회원 404', async () => {
            const response = await admin('GET', `/manager/users/${studentId}`);
            assert.equal(response.status, 200);
            assert.equal(response.json.user.id, studentId);
            assert.equal(response.json.user.username, 'student');
            assert.equal((await admin('GET', '/manager/users/999999')).status, 404);
        });

        it('PATCH /manager/users/:userId — 회원 닉네임 수정, 중복 닉네임 409', async () => {
            const edited = await admin('PATCH', `/manager/users/${viewerId}`, {
                nickname: '관리자가 바꾼 이름',
            });
            assert.equal(edited.status, 200, edited.json?.message);
            assert.equal(edited.json.user.nickname, '관리자가 바꾼 이름');
            assert.equal(
                (await admin('PATCH', `/manager/users/${viewerId}`, { nickname: '예제 원장' }))
                    .status,
                409,
            );
        });

        it('GET·PATCH /manager/users/:userId/role — 역할 조회와 변경', async () => {
            const role = await admin('GET', `/manager/users/${viewerId}/role`);
            assert.equal(role.status, 200);
            assert.equal(role.json.role, 'student');

            const adminRole = await Role.findOne({ where: { code: 'admin' } });
            const changed = await admin('PATCH', `/manager/users/${viewerId}/role`, {
                roleId: adminRole.id,
            });
            assert.equal(changed.status, 200, changed.json?.message);
            assert.equal(changed.json.user.role, 'admin');
            // 역할이 바뀌면 기존 로그인 세션은 끊긴다.
            assert.equal((await viewer('GET', '/user')).status, 401);
            await admin('PATCH', `/manager/users/${viewerId}/role`, { roleId: role.json.roleId });
            viewer = await login('viewer');
        });

        it('PATCH /manager/users/:userId/status — 정지·재승인, 마지막 관리자 보호', async () => {
            const suspended = await admin('PATCH', `/manager/users/${viewerId}/status`, {
                status: 'suspended',
            });
            assert.equal(suspended.status, 200);
            assert.equal(suspended.json.user.status, 'suspended');
            assert.equal((await viewer('GET', '/user')).status, 401);
            assert.equal(
                (await admin('PATCH', `/manager/users/${viewerId}/status`, { status: 'active' }))
                    .status,
                200,
            );
            viewer = await login('viewer');
            assert.equal(
                (await admin('PATCH', `/manager/users/${viewerId}/status`, { status: 'unknown' }))
                    .status,
                400,
            );
            assert.equal(
                (await admin('PATCH', `/manager/users/${adminId}/status`, { status: 'suspended' }))
                    .status,
                409,
            );
        });

        it('DELETE /manager/users/:userId — 회원 삭제, 마지막 관리자는 삭제 불가', async () => {
            const studentRole = await Role.findOne({ where: { code: 'student' } });
            const temp = await User.create({
                nickname: '삭제할 회원',
                username: 'remove_me',
                password_hash: 'unused',
                role_id: studentRole.id,
                status: 'active',
            });
            const removed = await admin('DELETE', `/manager/users/${temp.id}`);
            assert.equal(removed.status, 200);
            assert.equal(await User.findByPk(temp.id), null);
            assert.equal((await admin('DELETE', `/manager/users/${temp.id}`)).status, 404);
            assert.equal((await admin('DELETE', `/manager/users/${adminId}`)).status, 409);
        });
    });

    describe('역할 관리 /manager', () => {
        const trial = { code: 'trial', name: '체험 학생' };
        afterEach(() => Role.destroy({ where: { code: trial.code } }));

        it('GET /manager — 역할 목록', async () => {
            const response = await admin('GET', '/manager');
            assert.equal(response.status, 200);
            assert.deepEqual(response.json.roles.map((role) => role.code).sort(), [
                'admin',
                'student',
            ]);
        });

        it('POST /manager — 역할 추가, 잘못된 코드 400', async () => {
            const created = await admin('POST', '/manager', trial);
            assert.equal(created.status, 201);
            assert.equal((await Role.findByPk(created.json.roleId)).code, trial.code);
            assert.equal(
                (await admin('POST', '/manager', { code: 'Bad Code', name: 'x' })).status,
                400,
            );
        });

        it('PATCH /manager — 역할 이름 수정', async () => {
            const { id: roleId } = await Role.create(trial);
            assert.equal(
                (await admin('PATCH', '/manager', { roleId, name: '체험반' })).status,
                200,
            );
            const roles = (await admin('GET', '/manager')).json.roles;
            assert.equal(roles.find((role) => role.id === roleId).name, '체험반');
        });

        it('DELETE /manager — 역할 삭제, 기본 역할은 삭제 불가', async () => {
            const { id: roleId } = await Role.create(trial);
            assert.equal((await admin('DELETE', '/manager', { roleId })).status, 200);
            assert.equal((await admin('DELETE', '/manager', { roleId })).status, 404);
            const studentRole = await Role.findOne({ where: { code: 'student' } });
            assert.equal(
                (await admin('DELETE', '/manager', { roleId: studentRole.id })).status,
                409,
            );
        });
    });

    describe('개별 시청 권한 /manager/users/:userId/lectures', () => {
        afterEach(() => LectureAccess.destroy({ where: { user_id: viewerId } }));

        async function grantFirstLecture() {
            const granted = await admin('POST', `/manager/users/${viewerId}/lectures`, {
                lectureId: lectures[0],
            });
            assert.equal(granted.status, 201, granted.json?.message);
            assert.equal(granted.json.lectureId, lectures[0]);
        }

        it('POST — 학생에게 강의 시청 권한 부여, 관리자·없는 강의는 거절', async () => {
            const url = `/manager/users/${viewerId}/lectures`;
            const playback = `/courses/${courseId}/lectures/${lectures[0]}/playback`;
            assert.equal((await viewer('POST', playback)).status, 403);
            await grantFirstLecture();
            assert.equal((await viewer('POST', playback)).status, 200);
            assert.equal((await admin('POST', url, { lectureId: 999999 })).status, 404);
            assert.equal(
                (
                    await admin('POST', `/manager/users/${adminId}/lectures`, {
                        lectureId: lectures[0],
                    })
                ).status,
                409,
            );
            assert.equal((await student('POST', url, { lectureId: lectures[1] })).status, 403);
        });

        it('GET — 회원의 시청 권한 목록', async () => {
            await grantFirstLecture();
            const response = await admin('GET', `/manager/users/${viewerId}/lectures`);
            assert.equal(response.status, 200);
            assert.deepEqual(
                response.json.access.map((row) => row.lecture_id),
                [lectures[0]],
            );
            assert.equal(response.json.access[0].valid, true);
        });

        it('DELETE /:lectureId — 시청 권한 회수', async () => {
            await grantFirstLecture();
            const url = `/manager/users/${viewerId}/lectures/${lectures[0]}`;
            assert.equal((await admin('DELETE', url)).status, 200);
            assert.equal((await admin('DELETE', url)).status, 404);
            assert.deepEqual(
                (await admin('GET', `/manager/users/${viewerId}/lectures`)).json.access,
                [],
            );
        });
    });

    describe('회원 항목·로그인 설정 /manager/member-fields', () => {
        it('GET — 현재 회원 항목과 소셜 로그인 설정', async () => {
            const response = await admin('GET', '/manager/member-fields');
            assert.equal(response.status, 200);
            assert.deepEqual(response.json.fields.map((field) => field.key).sort(), [
                'nickname',
                'username',
            ]);
            assert.deepEqual(response.json.providers.map((item) => item.key).sort(), [
                'google',
                'kakao',
            ]);
            assert.ok(!JSON.stringify(response.json).includes('test-kakao-secret'));
        });

        it('PATCH — 항목 설정 저장, 잘못된 설정 400', async () => {
            const body = {
                fields: ['username', 'nickname'].map((key) => ({ key, enabled: true })),
            };
            const saved = await admin('PATCH', '/manager/member-fields', body);
            assert.equal(saved.status, 200, saved.json?.message);
            assert.equal(
                (await admin('PATCH', '/manager/member-fields', { fields: [null, null] })).status,
                400,
            );
            assert.equal(
                (
                    await admin('PATCH', '/manager/member-fields', {
                        fields: [{ key: 'role', enabled: true }],
                    })
                ).status,
                400,
            );
        });
    });

    describe('소셜 로그인 키 /manager/social-keys', () => {
        // 임시 설정 파일을 통한 정상 조회·저장은 tests/social-keys.test.js에서 검증한다.
        it('POST /:provider/reveal, PUT /:provider — 등록한 사이트 밖의 요청은 403', async () => {
            assert.equal((await client()('PUT', '/manager/social-keys/kakao', {})).status, 401);
            assert.equal((await student('PUT', '/manager/social-keys/kakao', {})).status, 403);
            for (const [method, url] of [
                ['POST', '/manager/social-keys/kakao/reveal'],
                ['PUT', '/manager/social-keys/google'],
            ]) {
                const response = await admin(
                    method,
                    url,
                    {},
                    { Origin: 'https://example.invalid' },
                );
                assert.equal(response.status, 403);
            }
        });
    });
});
