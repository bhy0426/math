// 안내 페이지·사진 API: /api/pages, /wp-content/uploads
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { describe, it, before, afterEach } = require('mocha');
const { Board, Course, LectureAccess, Page, PageImage, Question } = require('../../src/models');
const { defaultSections, defaultLayout } = require('../../shared/home-sections.mjs');
const { pageActions } = require('../../shared/page-actions.mjs');
const { base, client, login, freshData, classroomFixture } = require('./context');

// 1x1 PNG 이미지
const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8zwAAAgEBAM+X2XkAAAAASUVORK5CYII=',
    'base64',
);
const paragraph = '<!-- wp:paragraph --><p>학원 소개입니다.</p><!-- /wp:paragraph -->';

function upload(bytes, type = 'image/png') {
    const form = new FormData();
    form.append('file', new Blob([bytes], { type }), 'picture.png');
    form.append('title', '수업 사진');
    form.append('alt', '칠판');
    return form;
}

describe('Pages API (/api/pages)', () => {
    const draft = { title: '학원 소개', content: paragraph, revision: 0, status: 'draft' };
    let admin, student, guest;
    before(async () => {
        await freshData();
        admin = await login('admin');
        student = await login('student');
        guest = client();
    });

    afterEach(async () => {
        await Page.destroy({ where: { slug: 'info' } });
        await PageImage.destroy({ where: {} });
    });

    async function uploadPicture() {
        const saved = await admin('POST', '/pages/media', upload(png));
        assert.equal(saved.status, 201, saved.json?.message);
        return saved.json;
    }

    it('편집 API는 비로그인 401, 학생 403', async () => {
        for (const [request, status] of [
            [guest, 401],
            [student, 403],
        ]) {
            assert.equal((await request('GET', '/pages/info/edit')).status, status);
            assert.equal((await request('PUT', '/pages/info', {})).status, status);
            assert.equal((await request('GET', '/pages/media')).status, status);
            assert.equal((await request('POST', '/pages/media', upload(png))).status, status);
        }
    });

    it('GET /pages/:slug/edit — 편집용 원문과 수정 버전', async () => {
        const response = await admin('GET', '/pages/info/edit');
        assert.equal(response.status, 200);
        assert.equal(response.json.revision, 0);
        assert.equal((await admin('GET', '/pages/unknown/edit')).status, 404);
    });

    it('PUT /pages/:slug — 초안 저장 후 공개, 같은 버전으로 다시 저장하면 409', async () => {
        const saved = await admin('PUT', '/pages/info', draft);
        assert.equal(saved.status, 200, saved.json?.message);
        assert.equal(saved.json.content, paragraph);
        assert.equal((await guest('GET', '/pages/info')).status, 404);

        const published = await admin('PUT', '/pages/info', {
            ...draft,
            revision: saved.json.revision,
            status: 'publish',
        });
        assert.equal(published.status, 200);
        assert.equal((await admin('PUT', '/pages/info', draft)).status, 409);
    });

    it('GET /pages/:slug — 누구나 공개된 페이지를 본다', async () => {
        const published = await admin('PUT', '/pages/info', { ...draft, status: 'publish' });
        assert.equal(published.status, 200, published.json?.message);
        const response = await guest('GET', '/pages/info');
        assert.equal(response.status, 200);
        assert.deepEqual(response.json, { title: '학원 소개', html: '<p>학원 소개입니다.</p>' });
    });

    describe('페이지별 관리 버튼', () => {
        const actions = Object.values(pageActions);
        afterEach(() => Page.destroy({ where: { slug: actions.map((a) => a.slug) } }));

        for (const [page, { slug, title, initial, id }] of Object.entries(pageActions)) {
            const url = '/pages/' + slug;
            const request = (button, revision = 0) => ({
                title,
                status: 'publish',
                content: JSON.stringify({ button }),
                revision,
            });

            it(title + '은 원장이 위치를 바꾸고 숨기거나 복원할 수 있다', async () => {
                const guide = '/pages/' + page + '/edit';
                const guideBefore = await admin('GET', guide);
                assert.equal(guideBefore.status, 200);
                const first = await admin('GET', url);
                assert.deepEqual(first.json, { sections: initial, revision: 0 });
                const edit = await admin('GET', url + '/edit');
                assert.deepEqual(JSON.parse(edit.json.content), initial);
                const moved = { id, slot: 'content', x: 0 };
                const saved = await admin('PUT', url, request(moved));
                assert.equal(saved.status, 200, saved.json?.message);
                assert.deepEqual((await admin('GET', url)).json, {
                    sections: { button: moved },
                    revision: 1,
                });
                assert.equal((await admin('PUT', url, request(null))).status, 409);
                assert.equal((await admin('PUT', url, request(null, 1))).status, 200);
                assert.deepEqual((await admin('GET', url)).json.sections, { button: null });
                assert.equal((await admin('PUT', url, request(initial.button, 2))).status, 200);
                assert.deepEqual((await admin('GET', url)).json, {
                    sections: initial,
                    revision: 3,
                });
                assert.deepEqual((await admin('GET', guide)).json, guideBefore.json);
            });

            it(title + '은 저장 후에도 비회원과 학생에게 공개되지 않는다', async () => {
                assert.equal((await admin('PUT', url, request(initial.button))).status, 200);
                for (const [reader, status] of [
                    [guest, 401],
                    [student, 403],
                ]) {
                    assert.equal((await reader('GET', url)).status, status);
                    assert.equal((await reader('GET', url + '/edit')).status, status);
                    assert.equal((await reader('PUT', url, request(null, 1))).status, status);
                    const result = await reader(
                        'GET',
                        '/pages/search?q=' + encodeURIComponent(title),
                    );
                    assert.equal(result.status, 200);
                    for (const group of Object.values(result.json))
                        assert.deepEqual(group.items, []);
                }
            });

            it(title + '에 다른 버튼·임의 동작·잘못된 위치는 저장할 수 없다', async () => {
                for (const change of [
                    ...actions.filter((a) => a.id !== id).map((a) => ({ id: a.id })),
                    { url: '/courses' },
                    { action: 'delete' },
                    { slot: 'side' },
                    { x: -1 },
                    { x: 101 },
                    { x: 0.5 },
                    { x: '1' },
                ]) {
                    const result = await admin(
                        'PUT',
                        url,
                        request({ ...initial.button, ...change }),
                    );
                    assert.equal(result.status, 400);
                }
                for (const change of [
                    { status: 'draft' },
                    { title: '다른 제목' },
                    { content: JSON.stringify({ button: null, url: '/courses' }) },
                ]) {
                    assert.equal(
                        (await admin('PUT', url, { ...request(null), ...change })).status,
                        400,
                    );
                }
                assert.equal((await admin('GET', url)).json.revision, 0);
            });
        }
    });

    it('POST /pages/media — 사진 올리기, 이미지가 아니면 415', async () => {
        const image = await uploadPicture();
        assert.equal(image.title, '수업 사진');
        assert.equal(image.alt, '칠판');
        assert.equal(image.width, 1);
        assert.equal(
            (await admin('POST', '/pages/media', upload(Buffer.from('not an image')))).status,
            415,
        );
    });

    it('GET /pages/media — 사진 보관함 목록', async () => {
        const image = await uploadPicture();
        const response = await admin('GET', '/pages/media?page=1');
        assert.equal(response.status, 200);
        assert.deepEqual(response.json, { images: [image], hasNext: false });
        assert.deepEqual((await admin('GET', '/pages/media?id=' + image.id)).json.images, [image]);
    });

    it('GET /pages/media/:filename — 올린 사진 파일을 누구나 받는다', async () => {
        const image = await uploadPicture();
        const response = await fetch(base() + image.url);
        assert.equal(response.status, 200);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
        assert.equal((await guest('GET', '/pages/media/없는파일.png')).status, 404);
    });

    it('GET /wp-content/uploads/* — 예전 홈페이지 사진 주소', async () => {
        const root = process.env.PAGE_LEGACY_MEDIA_DIR;
        await fs.mkdir(path.join(root, '2024'), { recursive: true });
        await fs.writeFile(path.join(root, '2024', 'old.png'), png);
        const found = await fetch(base() + '/wp-content/uploads/2024/old.png');
        assert.equal(found.status, 200);
        assert.deepEqual(Buffer.from(await found.arrayBuffer()), png);
        assert.equal((await fetch(base() + '/wp-content/uploads/2024/none.png')).status, 404);
        assert.equal((await fetch(base() + '/wp-content/uploads/secret.txt')).status, 404);
    });
});

describe('GET /pages/search — 통합 검색', () => {
    const endpoint = '/pages/search';
    const guest = client();
    const preview = {
        title: '중등 수학 기초반',
        teacher: '예제 원장',
        description: '강좌 안에 강의가 들어가는 구조를 확인하는 예제입니다.',
    };
    let admin, student, viewer, courseId, lectures, board, privateQuestion;

    before(async () => {
        const data = await classroomFixture();
        ({ admin, student, viewer, courseId, lectures, board } = data);
        await Course.create({ title: '중등 비공개반', description: '원장용', is_published: false });
        const day = 24 * 60 * 60 * 1000;
        await LectureAccess.create({
            user_id: data.viewerId,
            lecture_id: lectures[0],
            starts_at: new Date(Date.now() - 2 * day),
            expires_at: new Date(Date.now() - day),
        });
        privateQuestion = await Question.create({
            user_id: data.studentId,
            title: '접선 질문',
            content: '기울기는 어떻게 구하나요?',
            answer: '미분계수를 구해 보세요.',
            answered_by: data.adminId,
            is_private: true,
        });
        await Question.create({ title: '공개 질문', content: '숙제 범위', is_private: false });
        await Board.bulkCreate(
            Array.from({ length: 11 }, (_, i) => ({
                title: '보충 일정 ' + i,
                content: i === 0 ? '100%_확정' : '예정',
                author_id: data.adminId,
            })),
        );
    });

    async function search(request, q, type, page) {
        const params = new URLSearchParams({ q });
        if (type) params.set('type', type);
        if (page) params.set('page', page);
        const { status, json } = await request('GET', endpoint + '?' + params);
        assert.equal(status, 200, json?.message);
        if (type && type !== 'all') assert.deepEqual(Object.keys(json), [type]);
        return json;
    }

    it('손님은 공개 강좌의 소개만 검색하고 강의·공지·질문 검색은 401', async () => {
        const result = await search(guest, '중등');
        assert.deepEqual(result.courses, { items: [preview], hasNext: false });
        for (const [type, q] of [
            ['lectures', '유리수'],
            ['boards', '학원 이용'],
            ['questions', '공개 질문'],
        ]) {
            const all = await search(guest, q);
            assert.deepEqual(all[type]?.items ?? [], []);
            assert.equal((await guest('GET', endpoint + '?q=x&type=' + type)).status, 401);
        }
    });

    describe('손님 강좌 검색과 홈 공개 설정', () => {
        const homeSlug = 'home-sections';
        afterEach(() => Page.destroy({ where: { slug: homeSlug } }));

        async function setCourseRegion(option, copy) {
            const layout = defaultLayout.map((r) => (r.id === 'courses' ? { ...r, ...option } : r));
            if (copy)
                layout.push({ id: 'custom-1', source: 'courses', width: 6, height: 0, ...copy });
            await Page.upsert({
                slug: homeSlug,
                title: '메인 영역',
                status: 'publish',
                revision: 1,
                html: '',
                content: JSON.stringify({ ...defaultSections, layout }),
            });
        }

        it('강좌를 숨기거나 회원·그룹 전용으로 바꾸면 손님 검색에서만 빠진다', async () => {
            for (const option of [
                { audience: 'members' },
                { audience: 'groups', groupIds: [1] },
                { hidden: true },
            ]) {
                await setCourseRegion(option);
                assert.deepEqual((await search(guest, '중등', 'courses')).courses, {
                    items: [],
                    hasNext: false,
                });
                assert.equal(
                    (await search(student, '중등', 'courses')).courses.items[0].id,
                    courseId,
                );
            }
        });

        it('원본이 회원 전용이면 독립된 공개 사본이 있을 때만 손님이 강좌 소개를 찾는다', async () => {
            const members = { audience: 'members' };
            const independent = { data: { courses: defaultSections.courses } };
            await setCourseRegion(members, {});
            assert.deepEqual((await search(guest, '중등')).courses.items, []);
            await setCourseRegion(members, independent);
            assert.deepEqual((await search(guest, '중등')).courses.items, [preview]);
            await setCourseRegion(members, { ...independent, ...members });
            assert.deepEqual((await search(guest, '중등')).courses.items, []);
        });

        it('손님 검색은 홈 정책을 한 번만 읽고 공개할 때만 강좌를 한 번 조회한다', async () => {
            const hook = 'guest-course-search';
            const reads = [];
            Page.addHook('beforeFind', hook, () => reads.push('home'));
            Course.addHook('beforeFind', hook, () => reads.push('courses'));
            try {
                await search(guest, '중등');
                assert.deepEqual(reads, ['home', 'courses']);
                await setCourseRegion({ hidden: true });
                reads.length = 0;
                await search(guest, '중등');
                assert.deepEqual(reads, ['home']);
            } finally {
                Page.removeHook('beforeFind', hook);
                Course.removeHook('beforeFind', hook);
            }
        });
    });

    it('학생은 시청 가능한 강좌와 강의만, 원장은 비공개 강좌와 미배정 강의도 검색한다', async () => {
        for (const q of ['중등', '예제 원장', '구조를 확인']) {
            const { courses } = await search(student, q, 'courses');
            assert.deepEqual(courses.items, [{ id: courseId, ...preview }]);
        }
        const { lectures: found } = await search(student, '2초 예제', 'lectures');
        assert.deepEqual(found.items, [
            {
                id: lectures[0],
                course_id: courseId,
                title: '1강 — 정수와 유리수',
                position: 1,
                course: { title: preview.title },
            },
        ]);
        assert.deepEqual((await search(viewer, '중등')).courses.items, []);
        assert.deepEqual((await search(viewer, '유리수')).lectures.items, []);
        assert.equal((await search(admin, '중등')).courses.items.length, 2);
        assert.equal((await search(admin, '문자와 식')).lectures.items[0].id, lectures[1]);
    });

    it('질문 제목·본문·답변도 공개 범위를 지키며 결과에 본문을 담지 않는다', async () => {
        const { id, title } = privateQuestion;
        for (const q of ['접선', '기울기', '미분계수']) {
            for (const request of [student, admin]) {
                assert.deepEqual((await search(request, q, 'questions')).questions.items, [
                    { id, title },
                ]);
            }
            assert.deepEqual((await search(viewer, q, 'questions')).questions.items, []);
        }
        assert.equal((await search(viewer, '숙제 범위')).questions.items[0].title, '공개 질문');
    });

    it('공지 제목과 본문을 검색하고 %와 _는 문자 그대로 찾는다', async () => {
        for (const q of ['학원 이용', '허용한 강의']) {
            assert.deepEqual((await search(student, q)).boards.items, [
                { id: board.id, title: board.title },
            ]);
        }
        for (const q of ['%', '_']) {
            const { boards } = await search(student, q, 'boards');
            assert.deepEqual(
                boards.items.map((item) => item.title),
                ['보충 일정 0'],
            );
        }
    });

    it('전체는 분류별 3개, 단일 분류는 10개씩 중복 없이 다음 쪽을 조회한다', async () => {
        const all = await search(student, '보충 일정');
        assert.deepEqual(Object.keys(all).sort(), ['boards', 'courses', 'lectures', 'questions']);
        assert.deepEqual(await search(student, '보충 일정', 'all'), all);
        assert.equal(all.boards.items.length, 3);
        assert.equal(all.boards.hasNext, true);
        const first = (await search(student, '보충 일정', 'boards', 1)).boards;
        const last = (await search(student, '보충 일정', 'boards', 2)).boards;
        assert.equal(first.items.length, 10);
        assert.equal(first.hasNext, true);
        assert.equal(last.items.length, 1);
        assert.equal(last.hasNext, false);
        assert.equal(new Set([...first.items, ...last.items].map((row) => row.id)).size, 11);
    });

    it('검색어는 1~160자, 누락·공백·허용하지 않는 분류·잘못된 페이지는 400', async () => {
        await search(student, 'a'.repeat(160));
        for (const query of [
            '',
            'q=',
            'q=%20',
            'q=' + 'a'.repeat(161),
            'q=x&type=users',
            'q=x&type=boards&page=0',
        ]) {
            assert.equal((await student('GET', endpoint + '?' + query)).status, 400, query);
        }
    });
});
