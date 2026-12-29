// 관리자 API: /api/manager (회원·역할·개별 시청 권한·회원 항목 설정·소셜 키)
// 그룹 API(/api/manager/groups)는 groups.test.js에서 검사한다.
const assert = require('node:assert/strict');
const { describe, it, before, afterEach } = require('mocha');
const { client, login, classroomFixture } = require('./context');
const { LectureAccess, Role, User, MemberField, MemberNote, Group } = require('../../src/models');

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
            assert.equal(
                (await request('GET', '/manager/users?includeNote=1&q=test')).status,
                status,
            );
            assert.equal(
                (await request('PUT', '/manager/users/' + studentId + '/note', { note: '테스트' }))
                    .status,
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

        it('GET /manager/users — 전체 회원에서 먼저 상태·아이디·닉네임으로 검색한 뒤 페이지를 나눈다', async () => {
            const role = await Role.findOne({ where: { code: 'student' } });
            const member = await User.create({
                nickname: '페이지 뒤쪽 신청자',
                username: 'waiting_student',
                role_id: role.id,
                password_hash: 'unused',
                status: 'pending',
            });
            const users = async (params) => {
                const response = await admin(
                    'GET',
                    '/manager/users?includeNote=1&limit=1&' + new URLSearchParams(params),
                );
                assert.equal(response.status, 200, response.json?.message);
                return response.json.users.map((person) => person.id);
            };
            try {
                assert.deepEqual(await users({ status: 'pending', q: 'waiting' }), [member.id]);
                assert.deepEqual(await users({ q: '뒤쪽 신청' }), [member.id]);
                assert.deepEqual(await users({ q: 'waiting', status: 'active' }), []);
                assert.deepEqual(await users({ status: 'active', q: 'student' }), [studentId]);
                await member.update({ status: 'suspended' });
                assert.deepEqual(await users({ status: 'pending' }), []);
                assert.deepEqual(await users({ status: 'suspended' }), [member.id]);
                for (const bad of ['status=wrong', 'q=a&q=b', 'q=' + 'a'.repeat(161)])
                    assert.equal((await admin('GET', '/manager/users?' + bad)).status, 400);
            } finally {
                await member.destroy();
            }
        });

        it('GET /manager/users — 역할·이름·상태·비고로 정렬한 뒤 페이지를 나눈다', async () => {
            const role = await Role.findOne({ where: { code: 'student' } });
            const people = [
                { nickname: 'Charlie', username: 'sort_1', status: 'suspended', note: 'banana' },
                { nickname: null, username: 'sort_bravo', status: 'active', note: '' },
                { nickname: 'alpha', username: 'sort_3', status: 'pending', note: 'Cherry' },
                { nickname: '가나다', username: 'sort_4', status: 'active', note: 'apple' },
            ];
            const ids = [];
            const sorted = async (params) => {
                const response = await admin('GET', '/manager/users?includeNote=1&' + params);
                assert.equal(response.status, 200, response.json?.message);
                return response.json.users.map((user) => user.id);
            };
            try {
                for (const { note, ...values } of people) {
                    const user = await User.create({
                        ...values,
                        role_id: role.id,
                        password_hash: 'unused',
                    });
                    ids.push(user.id);
                    if (note) await MemberNote.create({ user_id: user.id, note });
                }
                const [charlie, bravo, alpha, korean] = ids;
                const search = 'q=sort_&sort=';
                // 닉네임이 없는 회원은 화면처럼 아이디(sort_bravo)로 정렬한다.
                assert.deepEqual(await sorted(search + 'name'), [alpha, charlie, bravo, korean]);
                assert.deepEqual(await sorted(search + 'status'), [alpha, bravo, korean, charlie]);
                assert.deepEqual(await sorted(search + 'note'), [korean, charlie, alpha, bravo]);
                assert.deepEqual(await sorted(search + 'note&limit=2&page=2'), [alpha, bravo]);

                // 내림차순에서도 비고가 없는 회원은 맨 뒤에 둔다.
                const reversed = 'q=sort_&direction=desc&sort=';
                assert.deepEqual(await sorted(reversed + 'name'), [korean, bravo, charlie, alpha]);
                assert.deepEqual(await sorted(reversed + 'status'), [
                    charlie,
                    bravo,
                    korean,
                    alpha,
                ]);
                assert.deepEqual(await sorted(reversed + 'note'), [alpha, charlie, korean, bravo]);
                const lastRole = (await admin('GET', '/manager/users?sort=role&direction=desc'))
                    .json.users;
                assert.equal(lastRole.at(-1).canManage, true);
                assert.equal(lastRole[0].canManage, false);

                const roles = (await admin('GET', '/manager/users?sort=role')).json.users;
                const manageFlags = roles.map((user) => user.canManage);
                assert.deepEqual(
                    manageFlags,
                    [...manageFlags].sort((a, b) => b - a),
                );
                assert.equal(manageFlags[0], true);

                // 비고 정렬은 비고를 함께 조회하는 회원 관리 화면에서만 허용한다.
                for (const bad of [
                    'sort=wrong',
                    'sort=note',
                    'sort=name&sort=role',
                    'sort=name&direction=up',
                ])
                    assert.equal((await admin('GET', '/manager/users?' + bad)).status, 400, bad);
            } finally {
                await MemberNote.destroy({ where: { user_id: ids } });
                await User.destroy({ where: { id: ids } });
            }
        });

        it('아이디를 비활성화해도 회원 관리에서만 조회·검색되며 수정할 수 없다', async () => {
            const row = await MemberField.findByPk('username');
            const original = row.enabled;
            try {
                await row.update({ enabled: false });
                const url = '/manager/users?q=student';
                assert.deepEqual((await admin('GET', url)).json.users, []);
                const list = await admin('GET', url + '&includeNote=1');
                assert.equal(list.json.users[0].username, 'student');
                assert.equal('username' in (await student('GET', '/user')).json.user, false);
                assert.equal(
                    (await admin('PATCH', '/manager/users/' + studentId, { username: 'new_id' }))
                        .status,
                    400,
                );
            } finally {
                await row.update({ enabled: original });
            }
        });

        it('PUT /manager/users/:userId/note — 관리자 전용 비고를 저장·검색·수정·삭제한다', async () => {
            const path = '/manager/users/' + studentId + '/note';
            const search = '/manager/users?includeNote=1&q=' + encodeURIComponent('%_');
            const note = '복습 85%_수요일';
            const group = await Group.create({ name: '비고 미표시 확인반' });
            try {
                assert.equal((await admin('PUT', path, { note })).status, 200);
                const result = await admin('GET', search);
                assert.equal(result.headers.get('cache-control'), 'no-store');
                assert.deepEqual(
                    result.json.users.map((u) => [u.id, u.note]),
                    [[studentId, note]],
                );
                assert.deepEqual((await admin('GET', search + '&status=pending')).json.users, []);
                for (const url of [
                    '/manager/users',
                    '/manager/users?groupId=' + group.id + '&includeNote=1',
                ]) {
                    const users = (await admin('GET', url)).json.users;
                    assert.ok(users.some((u) => u.id === studentId));
                    assert.ok(users.every((u) => !('note' in u)));
                }
                assert.equal('note' in (await student('GET', '/user')).json.user, false);
                assert.equal((await student('PATCH', '/user', { note })).status, 400);
                assert.equal((await admin('PUT', path, { note: '가'.repeat(500) })).status, 200);
                assert.deepEqual((await admin('GET', search)).json.users, []);
                assert.equal((await admin('PUT', path, { note: '   ' })).status, 200);
                assert.equal(await MemberNote.findByPk(studentId), null);
            } finally {
                await group.destroy();
                await MemberNote.destroy({ where: { user_id: studentId } });
            }
        });

        it('회원 번호에 저장한 비고는 승인 대기·승인·정지·재승인·승인 해제 후에도 유지된다', async () => {
            const path = '/manager/users/' + viewerId;
            const note = '수요일 보충 수업';
            const search = '/manager/users?includeNote=1&q=' + encodeURIComponent(note);
            try {
                const states = ['pending', 'active', 'suspended', 'active', 'pending'];
                for (const [index, status] of states.entries()) {
                    const result = await admin('PATCH', path + '/status', { status });
                    assert.equal(result.status, 200, result.json?.message);
                    assert.equal('note' in result.json.user, false);
                    if (index === 0)
                        assert.equal((await admin('PUT', path + '/note', { note })).status, 200);
                    const list = await admin('GET', search + '&status=' + status);
                    assert.deepEqual(
                        list.json.users.map((user) => [user.id, user.status, user.note]),
                        [[viewerId, status, note]],
                    );
                }
            } finally {
                await MemberNote.destroy({ where: { user_id: viewerId } });
                await admin('PATCH', path + '/status', { status: 'active' });
                viewer = await login('viewer');
            }
        });

        it('비고 저장은 형식·글자 수를 검사하고 없는 회원은 거절한다', async () => {
            for (const body of [
                {},
                { note: 42 },
                { note: 'x', status: 'active' },
                { note: '가'.repeat(501) },
            ])
                assert.equal(
                    (await admin('PUT', '/manager/users/' + studentId + '/note', body)).status,
                    400,
                );
            assert.equal(
                (await admin('PUT', '/manager/users/999999/note', { note: '없음' })).status,
                404,
            );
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
            await MemberNote.create({ user_id: temp.id, note: '삭제할 기록' });
            const removed = await admin('DELETE', `/manager/users/${temp.id}`);
            assert.equal(removed.status, 200);
            assert.equal(await User.findByPk(temp.id), null);
            assert.equal(await MemberNote.findByPk(temp.id), null);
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
