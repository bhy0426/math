const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
require('./database-env');
process.env.SESSION_SECRET = randomUUID();
process.env.TEST_PASSWORD = randomUUID();
const imageTestRoot = path.join(os.tmpdir(), 'mathsite-images-' + randomUUID());
process.env.PAGE_IMAGES_DIR = path.join(imageTestRoot, '.local', 'page-media', 'images');
process.env.UPLOAD_DIR = path.resolve('.local/page-api-test');
const { sequelize, Page, PageImage, Group, GroupMember, Course } = require('../src/models');
const { resetData } = require('./reset-data');
const { client, loginPath } = require('./http-client');
const app = require('../src/app');
const {
    defaultLayout,
    defaultSections,
    maxBanners,
    maxCustomSections,
    minRegionWidth,
    validateLayout,
    textLimits,
    bannerDestination,
} = require('../shared/home-sections.mjs');
const {
    appearanceDefaults,
    boxBounds,
    fitsCanvas,
    validateBoxes,
} = require('../shared/banner-layout.mjs');
const { canvasMarkup, validateCanvasBoxes } = require('../shared/page-canvas.mjs');
const {
    emptyLibrary,
    libraryLimits,
    librarySlug,
    libraryTitle,
    validateLibrary,
} = require('../shared/editor-library.mjs');

const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8zwAAAgEBAM+X2XkAAAAASUVORK5CYII=',
    'base64',
);
const paragraph =
    '<!-- wp:paragraph --><p style="text-align:center">안내입니다.</p><!-- /wp:paragraph -->';
const headline = {
    kind: 'text',
    text: '수학 특강\n함께 시작해요',
    x: 0,
    y: 0,
    width: 780,
    height: 200,
    font: 'serif',
    size: 96,
    bold: true,
    italic: false,
    underline: true,
    align: 'left',
    color: '#124A9E',
    highlight: 'transparent',
};
const photo = {
    kind: 'image',
    image: '/api/pages/media/' + randomUUID() + '.png',
    alt: '수업 사진',
    x: 45,
    y: 40,
    width: 180,
    height: 120,
    rotation: 6,
};
let server, base, guest, admin, student, studentId;

function upload(bytes, type = 'image/png') {
    const form = new FormData();
    form.append('file', new Blob([bytes], { type }), 'picture.png');
    form.append('title', '수업 사진');
    form.append('alt', '칠판');
    return form;
}

describe('같은 학원 화면에서 안내문·사진 편집', function () {
    before(async function () {
        ({ studentId } = await resetData());
        server = app.listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        base = 'http://127.0.0.1:' + server.address().port;
        guest = client(() => base);
        admin = client(() => base);
        student = client(() => base);
        for (const [request, email] of [
            [admin, 'admin@mathsite.local'],
            [student, 'student@mathsite.local'],
        ]) {
            assert.equal(
                (
                    await request('POST', loginPath(email), {
                        email,
                        password: process.env.TEST_PASSWORD,
                    })
                ).status,
                200,
            );
        }
    });

    after(async function () {
        if (server) await new Promise((resolve) => server.close(resolve));
        await sequelize.close();
        await fs.rm(imageTestRoot, { recursive: true, force: true });
    });

    it('편집 원문·사진 보관함·변경 요청은 관리자만 접근한다', async () => {
        for (const [request, code] of [
            [guest, 401],
            [student, 403],
        ]) {
            assert.equal((await request('GET', '/pages/home/edit')).status, code);
            assert.equal((await request('GET', '/pages/media')).status, code);
            assert.equal((await request('PUT', '/pages/home', {})).status, code);
            assert.equal((await request('POST', '/pages/media', upload(png))).status, code);
        }
        assert.equal((await admin('GET', '/pages/unknown/edit')).status, 404);
    });

    it('초안의 원문을 유지하고 공개하면 같은 페이지의 정리된 본문만 반환한다', async () => {
        const before = await admin('GET', '/pages/info/edit');
        assert.equal(before.json.revision, 0);
        const draft = { title: '학원 소개', content: paragraph, revision: 0, status: 'draft' };
        const saved = await admin('PUT', '/pages/info', draft);
        assert.equal(saved.status, 200);
        assert.equal(saved.json.content, paragraph);
        assert.equal((await guest('GET', '/pages/info')).status, 404);
        assert.equal(
            (
                await admin('PUT', '/pages/info', {
                    ...draft,
                    revision: saved.json.revision,
                    status: 'publish',
                })
            ).status,
            200,
        );
        assert.deepEqual((await guest('GET', '/pages/info')).json, {
            title: '학원 소개',
            html: '<p style="text-align:center">안내입니다.</p>',
        });
    });

    it('강사 소개의 수업 안내는 원장만 학원 소개와 별도로 공개할 수 있다', async () => {
        const url = '/pages/teacher';
        const info = await admin('GET', '/pages/info/edit');
        assert.equal((await guest('GET', url)).status, 404);
        const draft = await admin('GET', url + '/edit');
        assert.equal(draft.status, 200);
        assert.equal(draft.json.title, '수업 안내');
        const publish = {
            ...draft.json,
            content: '<!-- wp:paragraph --><p>수학 수업 안내</p><!-- /wp:paragraph -->',
            status: 'publish',
        };
        try {
            assert.equal((await student('PUT', url, publish)).status, 403);
            assert.equal((await admin('PUT', url, publish)).status, 200);
            const shown = await guest('GET', url);
            assert.equal(shown.status, 200);
            assert.deepEqual(shown.json, { title: '수업 안내', html: '<p>수학 수업 안내</p>' });
            assert.deepEqual((await admin('GET', '/pages/info/edit')).json, info.json);
        } finally {
            await Page.destroy({ where: { slug: 'teacher' } });
        }
    });

    describe('강사 프로필 (/pages/teacher-profile)', function () {
        const slug = 'teacher-profile';
        const url = '/pages/' + slug;

        afterEach(async () => {
            await Page.destroy({ where: { slug } });
        });

        it('기본 프로필은 공개하고 원장만 원문을 조회·수정한다', async () => {
            const initial = await guest('GET', url);
            assert.equal(initial.status, 200);
            const { profile, revision } = initial.json;
            assert.equal(revision, 0);
            assert.equal(profile.name, '정다움');
            assert.deepEqual(Object.keys(profile.photos[0]).sort(), ['alt', 'image']);
            assert.deepEqual(Object.keys(profile.curriculum[0]).sort(), [
                'description',
                'title',
                'topic',
            ]);
            const edit = await admin('GET', url + '/edit');
            assert.equal(edit.status, 200);
            assert.ok(edit.json.title);
            assert.deepEqual(edit.json, {
                slug,
                title: edit.json.title,
                content: JSON.stringify(profile),
                status: 'publish',
                revision,
            });
            for (const [request, code] of [
                [guest, 401],
                [student, 403],
            ]) {
                assert.equal((await request('GET', url + '/edit')).status, code);
                assert.equal((await request('PUT', url, edit.json)).status, code);
            }
        });

        it('이름·사진 설명·수업 과정을 저장하고 이전 버전의 덮어쓰기를 막는다', async () => {
            const { json: edit } = await admin('GET', url + '/edit');
            const profile = JSON.parse(edit.content);
            profile.name = '김수학';
            profile.photos[0].alt = '칠판 앞에서 풀이하는 강사';
            profile.curriculum[0].topic = '이차함수와 접선';
            const saved = await admin('PUT', url, { ...edit, content: JSON.stringify(profile) });
            assert.equal(saved.status, 200, saved.json?.message);
            assert.equal((await admin('PUT', url, edit)).status, 409);
            assert.deepEqual((await guest('GET', url)).json, { profile, revision: 1 });
        });

        it('외부 사진·스크립트 주소·임의 필드는 저장하지 않는다', async () => {
            const { json: edit } = await admin('GET', url + '/edit');
            const profile = JSON.parse(edit.content);
            for (const image of ['https://example.org/photo.png', 'javascript:void(0)']) {
                const changed = structuredClone(profile);
                changed.photos[0].image = image;
                const body = { ...edit, content: JSON.stringify(changed) };
                assert.equal((await admin('PUT', url, body)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, { profile, revision: 0 });
            const content = JSON.stringify({ ...profile, extra: '임의 항목' });
            const response = await admin('PUT', url, { ...edit, content });
            // 요청을 거절하거나 허용된 필드만 저장해도 원문과 공개 응답에 임의 필드가 없어야 한다.
            assert.ok([200, 400].includes(response.status));
            const saved = await admin('GET', url + '/edit');
            assert.deepEqual(JSON.parse(saved.json.content), profile);
            assert.deepEqual((await guest('GET', url)).json.profile, profile);
        });
    });

    describe('화면별 안내문 공개 범위', function () {
        async function checkAudience(slug, readers) {
            const url = '/pages/' + slug;
            try {
                const edit = await admin('GET', url + '/edit');
                assert.equal(edit.status, 200, slug);
                const body = { ...edit.json, content: paragraph, status: 'publish' };
                const saved = await admin('PUT', url, body);
                assert.equal(saved.status, 200, saved.json?.message);
                for (const request of [guest, student, admin]) {
                    const result = await request('GET', url);
                    if (readers.includes(request)) {
                        assert.equal(result.status, 200, slug);
                        assert.match(result.json.html, /안내입니다/, slug);
                    } else {
                        assert.ok([401, 403].includes(result.status), slug);
                    }
                }
            } finally {
                await Page.destroy({ where: { slug } });
            }
        }

        it('비밀번호 재설정·검색·질문 안내는 비회원도 읽는다', async () => {
            for (const slug of ['reset', 'search-guide', 'qna'])
                await checkAudience(slug, [guest, student, admin]);
        });

        it('강좌 상세·강의·쪽지함·내 정보 안내는 로그인해야 읽는다', async () => {
            for (const slug of ['course-detail', 'lecture', 'inbox', 'profile'])
                await checkAudience(slug, [student, admin]);
        });

        it('회원·그룹·쪽지 발송·가입 설정 안내는 관리자만 읽는다', async () => {
            for (const tab of ['members', 'groups', 'messages', 'signup'])
                await checkAudience('manage-' + tab, [admin]);
        });
    });

    it('같은 수정 버전으로 두 번 저장하면 한 요청만 반영된다', async () => {
        const { json: open } = await admin('GET', '/pages/info/edit');
        const results = await Promise.all(
            ['첫 화면', '둘째 화면'].map((title) =>
                admin('PUT', '/pages/info', { ...open, title }),
            ),
        );
        assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
        const published = await guest('GET', '/pages/info');
        assert.equal(published.json.title, results.find((r) => r.status === 200).json.title);
    });

    it('열 폭과 행·그리드 배치를 편집 화면에서 저장한 그대로 공개한다', async () => {
        const raw =
            '<!-- wp:columns --><div class="wp-block-columns">' +
            '<!-- wp:column --><div class="wp-block-column" style="flex-basis:40%">' +
            '<!-- wp:group {"layout":{"type":"flex","orientation":"vertical","justifyContent":"center"},"style":{"spacing":{"blockGap":"12px"}}} -->' +
            '<div class="wp-block-group">' +
            paragraph +
            '</div><!-- /wp:group -->' +
            '</div><!-- /wp:column --></div><!-- /wp:columns -->' +
            '<!-- wp:group {"layout":{"type":"grid","columnCount":2}} --><div class="wp-block-group">' +
            paragraph +
            '</div><!-- /wp:group -->';
        const { json: initial } = await admin('GET', '/pages/login/edit');
        assert.equal(
            (await admin('PUT', '/pages/login', { ...initial, content: raw, status: 'publish' }))
                .status,
            200,
        );
        const { json: shown } = await guest('GET', '/pages/login');
        for (const expected of [
            'flex-basis:40%',
            'is-layout-flex',
            'flex-direction:column',
            'justify-content:center',
            'gap:12px',
            'is-layout-grid',
            'grid-template-columns:repeat(2, minmax(0, 1fr))',
        ])
            assert.ok(shown.html.includes(expected), expected);
        assert.ok(!shown.html.includes('data-mathsite-layout'));
    });

    it('빈 페이지를 동시에 처음 공개해도 한 버전만 생긴다', async () => {
        const { json: initial } = await admin('GET', '/pages/home/edit');
        assert.equal(initial.revision, 0);
        assert.equal(await Page.count({ where: { slug: 'home' } }), 0);
        const body = { ...initial, content: paragraph, status: 'publish' };
        const results = await Promise.all([
            admin('PUT', '/pages/home', body),
            admin('PUT', '/pages/home', body),
        ]);
        assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
        assert.equal((await admin('GET', '/pages/home/edit')).json.revision, 1);
    });

    it('기존 버튼 연결을 유지하고 새 기능 폼을 차단한다', async () => {
        const original =
            '<div class="wp-block-button"><a class="wp-block-button__link" href="/courses">강좌</a></div>';
        await Page.create({
            slug: 'boards',
            title: '안내',
            status: 'publish',
            revision: 1,
            content: original,
            html: original,
        });
        const { json: open } = await admin('GET', '/pages/boards/edit');
        const replace = (content) => admin('PUT', '/pages/boards', { ...open, content });
        assert.equal((await replace(original.replace('/courses', '/login'))).status, 400);
        assert.equal((await replace(original + '<form></form>')).status, 400);
        assert.equal((await replace(original.replace('강좌', '강좌 보기'))).status, 200);
    });

    it('기존 글을 그대로 저장하면 이관한 공개 HTML과 블록 원문을 모두 유지한다', async () => {
        const content = '<!-- wp:example/archived /-->';
        const html = '<p>이관한 안내</p>';
        await Page.create({
            slug: 'courses',
            title: '강좌',
            status: 'publish',
            revision: 1,
            content,
            html,
        });
        const { json: open } = await admin('GET', '/pages/courses/edit');
        assert.equal(
            (await admin('PUT', '/pages/courses', { ...open, title: '강좌 안내' })).status,
            200,
        );
        assert.equal((await guest('GET', '/pages/courses')).json.html, html);
        assert.equal((await admin('GET', '/pages/courses/edit')).json.content, content);
        const changed = await admin('PUT', '/pages/courses', {
            ...open,
            revision: 2,
            content: content + paragraph,
        });
        assert.equal(changed.status, 422);
        assert.equal((await guest('GET', '/pages/courses')).json.html, html);
    });

    it('본문을 수정해도 기존 사진의 주소와 공개된 크기별 이미지 목록이 유지된다', async () => {
        const file = '/wp-content/uploads/board.png';
        const content =
            '<!-- wp:image --><figure><img src="' + file + '"></figure><!-- /wp:image -->';
        const variants = '/wp-content/uploads/board-small.png 300w, ' + file + ' 1200w';
        await Page.create({
            slug: 'register',
            title: '가입',
            status: 'publish',
            revision: 1,
            content,
            html:
                '<figure><img src="' + file + '" srcset="' + variants + '" sizes="100vw"></figure>',
        });
        const { json: before } = await admin('GET', '/pages/register/edit');
        assert.equal(
            (await admin('PUT', '/pages/register', { ...before, content: content + paragraph }))
                .status,
            200,
        );
        const { json: updated } = await guest('GET', '/pages/register');
        assert.ok(updated.html.includes('srcset="' + variants + '"'));
        assert.ok(updated.html.includes('sizes="100vw"'));
        assert.ok(updated.html.includes('안내입니다.'));
    });

    it('관리자는 사진을 업로드·재선택하고 학생은 .local에 저장된 사진을 영구 주소로 볼 수 있다', async () => {
        const saved = await admin('POST', '/pages/media', upload(png));
        assert.equal(saved.status, 201);
        const image = saved.json;
        assert.equal(image.title, '수업 사진');
        assert.equal(image.alt, '칠판');
        assert.equal(image.type, 'image');
        assert.equal(image.width, 1);
        assert.deepEqual((await admin('GET', '/pages/media?page=1')).json, {
            images: [image],
            hasNext: false,
        });
        assert.deepEqual((await admin('GET', '/pages/media?id=' + image.id)).json.images, [image]);
        const published = await fetch(base + image.url);
        assert.equal(published.status, 200);
        assert.equal(published.headers.get('x-content-type-options'), 'nosniff');
        assert.deepEqual(Buffer.from(await published.arrayBuffer()), png);
        assert.equal((await guest('GET', '/pages/media/없는파일.png')).status, 404);
    });

    it('편집기를 거치지 않은 용량 초과 요청도 저장 전에 거절한다', async () => {
        const count = await PageImage.count();
        const oversized = Buffer.alloc(10 * 1024 * 1024 + 1);
        const response = await admin('POST', '/pages/media', upload(oversized));
        assert.equal(response.status, 413);
        assert.equal(await PageImage.count(), count);
    });

    it('이미지 형식 또는 내용이 잘못되면 파일·DB에 추가하지 않는다', async () => {
        const count = await PageImage.count();
        assert.equal(
            (await admin('POST', '/pages/media', upload(Buffer.from('not an image')))).status,
            415,
        );
        assert.equal((await admin('POST', '/pages/media', upload(png, 'image/gif'))).status, 415);
        assert.equal(await PageImage.count(), count);
    });

    describe('본문 자유 배치 영역', function () {
        const url = '/pages/info';
        const block = (boxes) => `<!-- wp:mathsite/canvas ${JSON.stringify({ boxes })} /-->`;

        it('본문과 그룹 안의 두 영역을 개별 편집해도 기존 글·사진·링크가 유지된다', async () => {
            const { json: page } = await admin('GET', url + '/edit');
            const { json: image } = await admin('POST', '/pages/media', upload(png));
            const picture = { ...photo, image: image.url, link: { to: '/courses', newTab: true } };
            const first = [headline, picture];
            const second = [{ ...headline, x: 120, y: 80, rotation: -5, link: null }];
            const source = (boxes) =>
                paragraph +
                block(first) +
                '<!-- wp:group --><div class="wp-block-group">' +
                block(boxes) +
                '</div><!-- /wp:group -->';
            const body = { ...page, content: source(second), status: 'publish' };
            assert.equal((await student('PUT', url, body)).status, 403);
            const saved = await admin('PUT', url, body);
            assert.equal(saved.status, 200);
            assert.equal((await admin('GET', url + '/edit')).json.content, body.content);
            assert.equal((await admin('PUT', url, body)).status, 409);

            const moved = [{ ...second[0], x: 180, fillOpacity: 50 }, picture];
            const edited = { ...saved.json, content: source(moved) };
            assert.equal((await admin('PUT', url, edited)).status, 200);
            assert.equal((await admin('GET', url + '/edit')).json.content, edited.content);
            assert.equal(
                (await guest('GET', url)).json.html,
                '<p style="text-align:center">안내입니다.</p>' +
                    canvasMarkup(first) +
                    '<div class="wp-block-group">' +
                    canvasMarkup(moved) +
                    '</div>',
            );
        });

        it('본문 기본 틀의 교재·질문 사진은 업로드 없이 공개하고 다시 편집할 수 있다', async () => {
            const { json: page } = await admin('GET', url + '/edit');
            const count = await PageImage.count();
            const pictures = [
                { ...photo, image: 'textbooks', alt: '교재' },
                { ...photo, image: 'questions', alt: '질문 노트', x: 300 },
            ];
            const content = block(pictures);
            const saved = await admin('PUT', url, { ...page, content, status: 'publish' });
            assert.equal(saved.status, 200);
            assert.equal((await guest('GET', url)).json.html, canvasMarkup(pictures));
            assert.equal((await admin('GET', url + '/edit')).json.content, content);
            assert.equal(await PageImage.count(), count);
        });

        it('잘못된 상자·링크·사진·직접 넣은 HTML 표식은 기존 저장본을 변경하지 않는다', async () => {
            const { json: page } = await admin('GET', url + '/edit');
            for (const invalid of [
                block([]),
                block(Array(17).fill(headline)),
                block([{ ...headline, kind: 'button', text: '버튼' }]),
                block([{ ...headline, x: -headline.width }]),
                block([{ ...headline, link: { to: '/manager', newTab: false } }]),
                block([photo]),
                block([{ ...photo, image: 'textbooks' }, photo]),
                block([{ ...photo, image: 'textbook' }]),
                block([{ ...photo, image: 'Questions' }]),
                block([{ ...photo, image: 'questions', alt: '' }]),
                block([{ ...photo, image: 'https://example.org/questions.png' }]),
                canvasMarkup([headline]),
                block([headline]) + canvasMarkup([headline]),
                '<!-- wp:mathsite/canvas {} /-->',
                '<!-- wp:mathsite/canvas -->문단<!-- /wp:mathsite/canvas -->',
            ]) {
                const response = await admin('PUT', url, { ...page, content: paragraph + invalid });
                assert.equal(response.status, 400, invalid.slice(0, 80));
            }
            assert.deepEqual((await admin('GET', url + '/edit')).json, page);
        });

        it('본문은 기능 버튼 없이 최대 16개를 허용하고 기존 배너는 버튼을 유지한다', () => {
            assert.equal(validateCanvasBoxes(Array(16).fill(headline)).length, 16);
            assert.throws(() => validateBoxes([headline], '강좌 보기'));
        });
    });

    describe('원장 전용 편집 보관함', function () {
        const url = '/pages/' + librarySlug;
        const original = {
            title: libraryTitle,
            status: 'private',
            content: JSON.stringify(emptyLibrary),
            revision: 0,
        };
        const save = (value, revision = 0) =>
            admin('PUT', url, { ...original, content: JSON.stringify(value), revision });
        const custom = { id: 'custom-1', width: 6, height: 150, frame: 'line', boxes: [headline] };
        const frame = { name: '안내', boxes: [headline] };
        const preset = { name: '기본', layout: defaultLayout };

        beforeEach(async () => {
            await Page.destroy({ where: { slug: librarySlug } });
        });

        it('원장만 목록을 읽고 수정하며 보관함은 공개 API로 열리지 않는다', async () => {
            const first = await admin('GET', url + '/edit');
            assert.deepEqual(first.json, { ...original, slug: librarySlug });
            for (const [request, code] of [
                [guest, 401],
                [student, 403],
            ]) {
                assert.equal((await request('GET', url + '/edit')).status, code);
                assert.equal((await request('PUT', url, original)).status, code);
            }
            for (const change of [
                { status: 'publish' },
                { status: 'draft' },
                { title: '메인 영역' },
                { content: '{' },
            ])
                assert.equal((await admin('PUT', url, { ...original, ...change })).status, 400);
            assert.equal(await Page.findByPk(librarySlug), null);
            assert.equal((await save({ ...emptyLibrary, frames: [frame] })).status, 200);
            const row = await Page.findByPk(librarySlug);
            assert.equal(row.status, 'private');
            assert.equal(row.html, '');
            assert.equal((await guest('GET', url)).status, 404);
            // 저장 상태가 잘못되어도 보관함의 공개 조회는 차단한다.
            await row.update({ status: 'publish', html: '비공개' });
            for (const request of [guest, student, admin])
                assert.equal((await request('GET', url)).status, 404);
        });

        it('자유 배치·글·사진 묶음을 저장하고 삭제해도 현재 홈은 그대로다', async () => {
            const homeUrl = '/pages/home-sections';
            const before = (await guest('GET', homeUrl)).json;
            const { json: image } = await admin('POST', '/pages/media', upload(png));
            const boxes = [
                headline,
                { ...photo, image: image.url },
                { ...photo, image: 'questions' },
            ];
            const layout = [...defaultLayout, { ...custom, boxes }].reverse().map((item, i) => ({
                ...item,
                position: { x: 80, y: 20 * i, width: 7500 },
            }));
            const saved = await save({
                layouts: [{ name: '  겨울 특강 ', layout }],
                frames: [{ name: '  안내  ', boxes }],
            });
            assert.equal(saved.status, 200);
            const again = await admin('GET', url + '/edit');
            assert.deepEqual(again.json, saved.json);
            assert.deepEqual(JSON.parse(again.json.content), {
                layouts: [{ name: '겨울 특강', layout }],
                frames: [{ name: '안내', boxes }],
            });
            assert.deepEqual((await guest('GET', homeUrl)).json, before);
            assert.equal((await save(emptyLibrary, 1)).status, 200);
            assert.deepEqual((await admin('GET', url + '/edit')).json, {
                ...original,
                slug: librarySlug,
                revision: 2,
            });
            assert.deepEqual((await guest('GET', homeUrl)).json, before);
            assert.equal((await fetch(base + image.url)).status, 200);
        });

        it('보관함은 여백으로 확장한 배치·숨김·비율·높이와 복사본의 참조를 유지한다', async () => {
            const copy = { id: 'custom-2', source: 'intro', width: 8, height: 100, fixed: true };
            const layout = [...defaultLayout, custom, copy].map((area, i) => ({
                ...area,
                ...(area.id === 'intro' && { hidden: true, label: '원장 인사' }),
                ...(area.id === 'banners' && { ratio: [16, 9] }),
                position: { x: 20, y: i * 90, width: i === 0 ? 700 : 6000, wide: true },
            }));
            const margins = {
                header: { left: 30, right: 40 },
                footer: { left: 60, right: 60 },
                bodyHeight: 2400,
            };
            const value = {
                ...emptyLibrary,
                layouts: [preset, { name: '안내 복사', layout, margins }],
            };
            const saved = await save(value);
            assert.equal(saved.status, 200);
            assert.deepEqual(JSON.parse(saved.json.content), value);
            delete layout.at(-1).position.wide;
            assert.equal((await save(value, 1)).status, 400);
            layout.at(-1).position.wide = true;
            layout.at(-1).source = custom.id;
            assert.equal((await save(value, 1)).status, 400);
            assert.deepEqual((await admin('GET', url + '/edit')).json, saved.json);
        });

        it('미등록 사진·잘못된 배치·기능 버튼·누락·중복은 기존 저장본을 바꾸지 않는다', async () => {
            const saved = await save({ layouts: [preset], frames: [frame] });
            assert.equal(saved.status, 200);
            const missingPhoto = [...defaultLayout, { ...custom, boxes: [photo] }];
            for (const value of [
                null,
                { frames: [] },
                { ...emptyLibrary, unknown: [] },
                { ...emptyLibrary, layouts: [{ ...preset, layout: defaultLayout.slice(1) }] },
                { ...emptyLibrary, layouts: [{ ...preset, layout: missingPhoto }] },
                { ...emptyLibrary, layouts: [preset, { ...preset, name: '기본 ' }] },
                { ...emptyLibrary, frames: [frame, { ...frame, name: ' 안내' }] },
                ...[
                    { name: '' },
                    { name: '가'.repeat(31) },
                    { name: '두\n줄' },
                    { html: '<b>안내</b>' },
                    { boxes: [] },
                    { boxes: [photo] },
                    { boxes: [{ ...headline, kind: 'button', text: '기능' }] },
                ].map((change) => ({ ...emptyLibrary, frames: [{ ...frame, ...change }] })),
            ])
                assert.equal((await save(value, 1)).status, 400);
            assert.deepEqual((await admin('GET', url + '/edit')).json, saved.json);
        });

        it('같은 버전으로 다른 목록을 저장하면 한 건만 반영된다', async () => {
            assert.equal((await save(emptyLibrary)).status, 200);
            const results = await Promise.all([
                save({ ...emptyLibrary, layouts: [preset] }, 1),
                save({ ...emptyLibrary, frames: [frame] }, 1),
            ]);
            assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
            const winner = results.find((r) => r.status === 200);
            assert.deepEqual((await admin('GET', url + '/edit')).json, winner.json);
        });

        it('배치 10개·프레임 20개까지 허용하고 JSON 요청 크기도 제한한다', () => {
            const entries = (count, item) =>
                Array.from({ length: count }, (_, i) => ({ ...item, name: '저장 ' + i }));
            const full = { layouts: entries(10, preset), frames: entries(20, frame) };
            assert.deepEqual(validateLibrary(full), full);
            assert.throws(() => validateLibrary({ ...full, layouts: entries(11, preset) }));
            assert.throws(() => validateLibrary({ ...full, frames: entries(21, frame) }));

            const boxes = Array(16).fill({ ...headline, text: '"'.repeat(180) });
            const layout = [...defaultLayout];
            for (let i = 1; i <= maxCustomSections; i++)
                layout.push({ ...custom, id: 'custom-' + i, boxes });
            const large = { ...emptyLibrary, layouts: entries(libraryLimits.layouts, { layout }) };
            assert.ok(Buffer.byteLength(JSON.stringify(large)) < 1024 * 1024);
            assert.throws(() => validateLibrary(large), /1MB/);
        });
    });

    describe('홈 영역 편집', function () {
        const slug = 'home-sections';
        const url = '/pages/' + slug;
        const save = (sections, revision = 0) =>
            admin('PUT', url, {
                title: '메인 영역',
                status: 'publish',
                content: JSON.stringify(sections),
                revision,
            });

        beforeEach(async () => {
            await Page.destroy({ where: { slug } });
        });

        it('저장 전에는 기본 구성을 공개하고 원장만 편집·저장할 수 있다', async () => {
            assert.deepEqual((await guest('GET', url)).json, {
                sections: defaultSections,
                revision: 0,
            });
            assert.equal(await Page.count({ where: { slug } }), 0);
            const draft = await admin('GET', url + '/edit');
            assert.equal(draft.status, 200);
            assert.deepEqual(JSON.parse(draft.json.content), defaultSections);
            for (const [request, code] of [
                [guest, 401],
                [student, 403],
            ]) {
                assert.equal((await request('GET', url + '/edit')).status, code);
                assert.equal((await request('PUT', url, draft.json)).status, code);
            }
            assert.equal(
                (await admin('PUT', url, { ...draft.json, status: 'private' })).status,
                400,
            );
            assert.equal((await admin('PUT', url, { ...draft.json, content: '{' })).status, 400);
        });

        it('표시 대상에 없는 기본 영역·공유 사본·자유 영역의 원문을 응답에서 지운다', async () => {
            const sections = structuredClone({ ...defaultSections, layout: defaultLayout });
            sections.banners[0].title = '회원 비밀 배너';
            sections.layout[0].audience = 'members';
            sections.layout[0].label = '회원 전용 이름';
            sections.layout.push(
                { id: 'custom-1', source: 'banners', width: 12, height: 0 },
                { id: 'custom-2', boxes: [headline], width: 12, height: 0, audience: 'members' },
            );
            assert.equal((await save(sections)).status, 200);
            const response = await guest('GET', url);
            assert.equal(response.status, 200);
            assert.match(response.headers.get('cache-control'), /no-store/);
            assert.doesNotMatch(
                JSON.stringify(response.json),
                /회원 비밀|회원 전용|수학 특강|custom-/,
            );
            assert.equal(response.json.sections.layout[0].hidden, true);
            assert.equal(
                (await student('GET', url)).json.sections.banners[0].title,
                '회원 비밀 배너',
            );
            assert.deepEqual((await admin('GET', url)).json.sections, sections);
        });

        describe('표시 대상에 따른 자유 배치', () => {
            const at = (id, y, options = {}, position = {}) => ({
                id,
                width: 12,
                height: 0,
                ...options,
                position: { x: 0, width: 10000, y, ...position },
            });
            const positions = (regions) =>
                regions.filter((r) => !r.hidden).map((r) => r.position.y);
            const read = async (request) => (await request('GET', url)).json.sections.layout;

            it('로그인 전에는 강좌 한 줄만 접고 두 열의 간격과 겹침 순서를 유지한다', async () => {
                const layout = [
                    at('banners', 0, { height: 461 }, { overlap: true }),
                    at('shortcuts', 475),
                    at('courses', 647, { audience: 'members' }),
                    at('custom-2', 912, { boxes: [headline] }, { width: 4900 }),
                    at('custom-3', 912, { boxes: [headline] }, { x: 5100, width: 4900 }),
                    at('boards', 1162, {}, { zone: 'main' }),
                    at('intro', 0, { hidden: true }),
                ];
                assert.equal((await save({ ...defaultSections, layout })).status, 200);
                const result = await read(guest);
                assert.deepEqual(positions(result), [0, 475, 647, 647, 897]);
                assert.deepEqual(
                    result.map((r) => r.id),
                    layout.map((r) => r.id),
                );
                assert.deepEqual(result[4].position, { x: 5100, width: 4900, y: 647 });
                assert.deepEqual(positions(await read(student)), positions(layout));
                assert.deepEqual(await read(admin), layout);
            });

            it('그룹 전용 원본과 사본이 연속으로 빠져도 일부만 사라진 줄은 남긴다', async () => {
                const group = await Group.create({ name: '배치 검증반' });
                try {
                    const restricted = { audience: 'groups', groupIds: [group.id] };
                    const layout = [
                        at('banners', 20),
                        at('shortcuts', 200, restricted),
                        at('custom-1', 320, { source: 'shortcuts' }),
                        at('custom-2', 460, {
                            ...restricted,
                            source: 'boards',
                            data: { boards: { title: '반별 소식', limit: 1 } },
                        }),
                        at('courses', 650, restricted, { width: 5000 }),
                        at('boards', 650, {}, { x: 5000, width: 5000 }),
                        at('intro', 880),
                    ];
                    assert.equal((await save({ ...defaultSections, layout })).status, 200);
                    const result = await read(student);
                    assert.deepEqual(positions(result), [20, 200, 430]);
                    assert.doesNotMatch(
                        JSON.stringify(result),
                        /custom-|반별 소식|groupIds|audience/,
                    );
                    await GroupMember.create({ group_id: group.id, user_id: studentId });
                    assert.deepEqual(positions(await read(student)), positions(layout));
                } finally {
                    await group.destroy();
                }
            });

            it('이미 숨긴 영역·겹쳐 있는 줄·사이드·상하단·고정 위치를 보존한다', async () => {
                const member = { audience: 'members' };
                const card = { boxes: [headline] };
                const layout = [
                    at('banners', 0, { fixed: true, height: 300 }),
                    at('courses', 160, member),
                    at('shortcuts', 350),
                    at('intro', 400, { hidden: true }),
                    at('custom-1', 490, { ...card, ...member }),
                    at('boards', 680),
                    at('custom-2', 540, card, { zone: 'right' }),
                    at('custom-3', 60, card, { zone: 'header' }),
                    at('custom-4', 30, card, { zone: 'footer' }),
                    at('custom-5', 850, card, { lockMove: true }),
                ];
                assert.equal((await save({ ...defaultSections, layout })).status, 200);
                assert.deepEqual(positions(await read(guest)), [0, 350, 490, 540, 60, 30, 850]);
            });
        });

        it('시맨틱 태그·스크롤·효과를 보존하고 허용하지 않은 설정은 거절한다', async () => {
            const [first, ...rest] = defaultLayout;
            const banner = {
                ...first,
                tag: 'header',
                scroll: 'reveal',
                gap: 15,
                effect: 'rise',
                duration: 550,
            };
            const layout = [banner, ...rest];
            const sections = { ...defaultSections, layout, headerScroll: 'reveal' };
            assert.equal((await save(sections)).status, 200);
            for (const invalid of [
                { tag: 'script' },
                { scroll: 'other' },
                { effect: 'other' },
                { gap: -1 },
                { duration: 10000 },
            ]) {
                const changed = [{ ...banner, ...invalid }, ...rest];
                assert.equal((await save({ ...defaultSections, layout: changed }, 1)).status, 400);
            }
            assert.equal((await save(defaultSections, 1)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections, sections);
        });

        it('그룹 중 한 곳에 소속되면 보이고, 탈퇴하거나 그룹이 삭제되면 즉시 숨긴다', async () => {
            const first = await Group.create({ name: '첫 영역 그룹' });
            const second = await Group.create({ name: '다음 영역 그룹' });
            const region = {
                id: 'custom-1',
                source: 'boards',
                data: { boards: { title: '두 그룹 안내', limit: 2 } },
                width: 6,
                height: 0,
                audience: 'groups',
                groupIds: [first.id, second.id],
            };
            const data = { ...defaultSections, layout: [...defaultLayout, region] };
            assert.equal((await save(data)).status, 200);
            const shown = async (request) => (await request('GET', url)).json.sections.layout;
            assert.deepEqual(await shown(guest), defaultLayout);
            assert.deepEqual(await shown(student), defaultLayout);
            assert.deepEqual(await shown(admin), data.layout);
            const member = { group_id: second.id, user_id: studentId };
            await GroupMember.create(member);
            const allowed = (await shown(student)).at(-1);
            assert.equal(allowed.data.boards.title, '두 그룹 안내');
            assert.equal(allowed.groupIds, undefined);
            await GroupMember.destroy({ where: member });
            assert.deepEqual(await shown(student), defaultLayout);
            await GroupMember.create(member);
            await second.destroy();
            assert.deepEqual(await shown(student), defaultLayout);
            // 기존 설정은 보존하고, 사라진 그룹을 새로 지정하는 경우만 거부한다.
            assert.equal((await save({ ...data, autoPlay: false }, 1)).status, 200);
            assert.deepEqual(await shown(guest), defaultLayout);
            const copy = { ...region, id: 'custom-2' };
            assert.equal((await save({ ...data, layout: [...data.layout, copy] }, 2)).status, 400);
            await first.destroy();
        });

        it('표시 대상을 잘못 지정해도 전체 공개로 바뀌지 않는다', async () => {
            const [first, ...rest] = defaultLayout;
            for (const rule of [
                { audience: 'everyone' },
                { audience: 'groups' },
                { audience: 'groups', groupIds: [] },
                { audience: 'groups', groupIds: [0] },
                { audience: 'groups', groupIds: [4294967295] },
            ]) {
                const layout = [{ ...first, ...rule }, ...rest];
                assert.equal((await save({ ...defaultSections, layout })).status, 400);
            }
            assert.equal((await guest('GET', url)).json.revision, 0);
        });

        it('학원 안내와 독립 사본의 주소를 직접 요청해도 각각의 표시 대상을 적용한다', async () => {
            const revision = (await admin('GET', '/pages/home/edit')).json.revision;
            const body = { title: '학원 안내', content: paragraph, status: 'publish', revision };
            assert.equal((await admin('PUT', '/pages/home', body)).status, 200);
            const layout = structuredClone(defaultLayout);
            layout.find((r) => r.id === 'intro').audience = 'members';
            layout.push({
                id: 'custom-1',
                source: 'intro',
                width: 12,
                height: 0,
                audience: 'members',
                data: { from: 'home' },
            });
            const saved = await save({ ...defaultSections, layout });
            assert.equal(saved.status, 200);
            const copy = JSON.parse(saved.json.content).layout.at(-1).data.page;
            assert.ok(!JSON.stringify((await guest('GET', url)).json).includes(copy));
            for (const page of ['home', copy]) {
                assert.equal((await guest('GET', '/pages/' + page)).status, 404);
                assert.equal((await student('GET', '/pages/' + page)).status, 200);
                assert.equal((await admin('GET', '/pages/' + page + '/edit')).status, 200);
            }
        });

        it('손님에게 보이는 강좌 영역의 최대 개수만큼 공개 강좌 소개만 반환한다', async () => {
            const preview = url + '?preview=1';
            const courses = await Course.bulkCreate([
                { title: '수업 가', description: '가' },
                { title: '수업 나', description: '나' },
                { title: '비밀 수업', description: '비공개', is_published: false },
            ]);
            try {
                const initial = (await guest('GET', preview)).json;
                assert.equal(initial.coursePreview.length, defaultSections.courses.limit);
                assert.ok(initial.coursePreview.every((course) => course.title !== '비밀 수업'));
                assert.deepEqual(Object.keys(initial.coursePreview[0]).sort(), [
                    'description',
                    'teacher',
                    'title',
                ]);
                assert.equal((await student('GET', preview)).json.coursePreview, undefined);
                assert.equal((await guest('GET', '/courses')).status, 401);
                const layout = structuredClone(defaultLayout);
                layout.find((r) => r.id === 'courses').audience = 'members';
                assert.equal((await save({ ...defaultSections, layout })).status, 200);
                assert.equal((await guest('GET', preview)).json.coursePreview, undefined);
                layout.push({
                    id: 'custom-1',
                    source: 'courses',
                    width: 6,
                    height: 0,
                    data: { courses: { title: '추천 강좌', limit: 1 } },
                });
                assert.equal((await save({ ...defaultSections, layout }, 1)).status, 200);
                assert.equal((await guest('GET', preview)).json.coursePreview.length, 1);
            } finally {
                await Course.destroy({ where: { id: courses.map((course) => course.id) } });
            }
        });

        it('영역 순서·크기와 자유 영역을 저장하고 구버전의 배너 수정에도 배치를 유지한다', async () => {
            const { json: image } = await admin('POST', '/pages/media', upload(png));
            const layout = structuredClone(defaultLayout).reverse();
            layout[0].width = 4;
            layout[0].height = 1200;
            layout[1].frame = 'paper';
            layout[3].frame = 'line';
            layout.splice(1, 0, {
                id: 'custom-8',
                width: 8,
                height: 200,
                frame: 'accent',
                boxes: [headline, { ...photo, image: image.url }, { ...photo, image: 'textbooks' }],
            });
            const saved = await save({ ...defaultSections, layout });
            assert.equal(saved.status, 200);
            assert.deepEqual((await student('GET', url)).json.sections.layout, layout);
            const legacy = { ...defaultSections, autoPlay: false };
            assert.equal((await save(legacy, 1)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections, { ...legacy, layout });
            assert.equal((await save({ ...legacy, layout: defaultLayout }, 1)).status, 409);
            assert.equal((await save({ ...legacy, layout: defaultLayout }, 2)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout, defaultLayout);
        });

        it('영역 이름을 수정하거나 지워도 기존 영역과 사본의 연결을 유지한다', async () => {
            const [first, ...rest] = defaultLayout;
            const layout = [
                { ...first, label: '  겨울 특강  ' },
                ...rest,
                { id: 'custom-2', source: 'intro', label: '일정', width: 6, height: 0 },
                { id: 'custom-1', boxes: [headline], width: 12, height: 0, label: '자유 글' },
            ];
            assert.equal((await save({ ...defaultSections, layout })).status, 200);
            const draft = await admin('GET', url + '/edit');
            const saved = JSON.parse(draft.json.content).layout;
            assert.deepEqual(saved, [{ ...first, label: '겨울 특강' }, ...layout.slice(1)]);
            delete saved[0].label;
            assert.equal((await save({ ...defaultSections, layout: saved }, 1)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout, [
                first,
                ...layout.slice(1),
            ]);
        });

        it('영역 템플릿의 그림·도형과 저장 프레임은 재사용해도 원본과 독립적이다', async () => {
            const { templates } = await import('../client/src/shared/region-templates/catalog.mjs');
            const { name, boxes } = templates.find((t) =>
                t.boxes.some((b) => b.image === 'solids'),
            );
            const frame = { name, boxes };
            const body = {
                title: libraryTitle,
                status: 'private',
                content: JSON.stringify({ ...emptyLibrary, frames: [frame] }),
                revision: (await admin('GET', '/pages/' + librarySlug + '/edit')).json.revision,
            };
            assert.equal((await admin('PUT', '/pages/' + librarySlug, body)).status, 200);
            const added = {
                id: 'custom-1',
                width: 12,
                height: 0,
                label: name,
                boxes: structuredClone(boxes),
            };
            added.boxes.find((box) => box.kind === 'text').text = '수정한 문구';
            const layout = [...defaultLayout, added];
            assert.equal((await save({ ...defaultSections, layout })).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout.at(-1), added);
            const original = await admin('GET', '/pages/' + librarySlug + '/edit');
            assert.deepEqual(JSON.parse(original.json.content).frames, [frame]);
            added.boxes[0].image = 'solid:#zzzzzz';
            assert.equal((await save({ ...defaultSections, layout }, 1)).status, 400);
            assert.equal((await guest('GET', url)).json.revision, 1);
        });

        it('사본의 배너·글상자·목록 설정과 양쪽 여백을 원본과 별도로 저장한다', async () => {
            const banners = structuredClone(defaultSections.banners);
            banners[0].boxes = [
                headline,
                { ...headline, kind: 'button', text: banners[0].button, y: 225 },
            ];
            const banner = {
                id: 'custom-1',
                source: 'banners',
                width: 12,
                height: 0,
                data: { banners, autoPlay: false },
            };
            const list = {
                id: 'custom-2',
                source: 'courses',
                width: 6,
                height: 0,
                data: { courses: { title: '사본 목록', limit: 2 } },
            };
            const layout = [...defaultLayout, banner, list];
            const margins = { left: 0, right: 87 };
            const value = { ...defaultSections, layout, margins };
            assert.equal((await save(value)).status, 200);
            const edited = (await student('GET', url)).json.sections;
            edited.banners[0].title = '새 배너';
            edited.courses.title = '새 강좌';
            assert.equal((await save(edited, 1)).status, 200);
            const after = (await guest('GET', url)).json.sections;
            assert.deepEqual(after.layout.slice(-2), [banner, list]);
            assert.deepEqual(after.margins, margins);
            assert.equal(after.courses.title, '새 강좌');
            assert.equal((await save(defaultSections, 2)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.margins, margins);
            const { margins: _, ...reset } = value;
            assert.equal((await save(reset, 3)).status, 200);
            assert.equal((await guest('GET', url)).json.sections.margins, undefined);
        });

        it('본문·헤더·푸터 여백을 각각 저장하고 원하는 부분만 기본값으로 되돌린다', async () => {
            const header = { left: 0, right: 400 };
            const footer = { left: 60, right: 60 };
            const page = { ...defaultSections, layout: defaultLayout };
            const changes = [{ left: 10, right: 20, header, footer }, { header }, { footer }];
            for (const [revision, margins] of changes.entries()) {
                assert.equal((await save({ ...page, margins }, revision)).status, 200);
                assert.deepEqual((await guest('GET', url)).json.sections.margins, margins);
            }
            assert.equal((await save(page, changes.length)).status, 200);
            assert.equal((await guest('GET', url)).json.sections.margins, undefined);
        });

        it('헤더·본문·푸터 높이는 여백 없이도 지정하고 각 높이를 독립적으로 복원한다', async () => {
            const page = { ...defaultSections, layout: defaultLayout };
            const heights = { headerHeight: 1200, bodyHeight: 30000, footerHeight: 0 };
            assert.equal((await save({ ...page, margins: heights })).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.margins, heights);
            const margins = { left: 32, right: 64, footerHeight: 1200 };
            assert.equal((await save({ ...page, margins }, 1)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.margins, margins);
        });

        it('여백이 비었거나 한쪽이 빠지거나 높이가 허용 범위를 벗어나면 기존 설정을 유지한다', async () => {
            const header = { left: 40, right: 40 };
            const page = { ...defaultSections, layout: defaultLayout, margins: { header } };
            assert.equal((await save(page)).status, 200);
            for (const margins of [
                null,
                {},
                { left: 20, header },
                { header: null },
                { footer: { right: 10 } },
                { footer: { left: 0, right: 401 } },
                { header: { ...header, extra: 10 } },
                { header, unknown: 0 },
                { headerHeight: 1201 },
                { footerHeight: -1 },
                { footerHeight: 1201 },
                { header, bodyHeight: 30001 },
                { bodyHeight: 0.5 },
                { headerHeight: '32' },
                { footerHeight: null },
            ]) {
                assert.equal((await save({ ...page, margins }, 1)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, { sections: page, revision: 1 });
        });

        it('사본도 같은 이미지·내용 검사를 거치며 잘못된 여백을 저장하지 않는다', async () => {
            for (const left of [-1, 401, 0.5, '12']) {
                assert.equal(
                    (await save({ ...defaultSections, margins: { left, right: 0 } })).status,
                    400,
                );
            }
            const banner = { id: 'custom-1', source: 'banners', width: 12, height: 0 };
            const missing = '/api/pages/media/' + randomUUID() + '.png';
            for (const data of [
                { boards: defaultSections.boards },
                { autoPlay: true, banners: [{ ...defaultSections.banners[0], image: missing }] },
            ]) {
                const layout = [...defaultLayout, { ...banner, data }];
                assert.equal((await save({ ...defaultSections, layout })).status, 400);
            }
            assert.equal((await guest('GET', url)).json.revision, 0);
        });

        it('학원 안내는 독립 본문으로 분리하고 삭제한 사본은 공개하지 않는다', async () => {
            const original = '/pages/home';
            const revision = (await admin('GET', original + '/edit')).json.revision;
            const body = { title: '원본 안내', content: paragraph, revision, status: 'publish' };
            assert.equal((await admin('PUT', original, body)).status, 200);
            const intro = {
                id: 'custom-1',
                source: 'intro',
                width: 12,
                height: 0,
                data: { from: 'home' },
            };
            const layout = [...defaultLayout, intro];
            const saved = await save({ ...defaultSections, layout });
            assert.equal(saved.status, 200);
            const copy = '/pages/' + JSON.parse(saved.json.content).layout.at(-1).data.page;
            assert.equal((await student('GET', copy + '/edit')).status, 403);
            assert.equal(
                (
                    await admin('PUT', original, {
                        ...body,
                        title: '변경한 원본',
                        revision: revision + 1,
                    })
                ).status,
                200,
            );
            assert.equal((await guest('GET', copy)).json.title, body.title);
            const draft = (await admin('GET', copy + '/edit')).json;
            assert.equal(draft.content, paragraph);
            assert.equal(
                (await admin('PUT', copy, { ...draft, title: '변경한 사본' })).status,
                200,
            );
            assert.equal((await guest('GET', original)).json.title, '변경한 원본');
            assert.equal((await guest('GET', copy)).json.title, '변경한 사본');
            assert.equal(
                (await save({ ...defaultSections, layout: defaultLayout }, 1)).status,
                200,
            );
            assert.equal((await guest('GET', copy)).status, 404);
        });

        it('안내 복제 도중 저장이 실패하면 새 본문과 배치를 함께 취소한다', async () => {
            const before = await Page.count();
            const intro = {
                id: 'custom-1',
                source: 'intro',
                width: 12,
                height: 0,
                data: { from: 'home' },
            };
            const lost = { ...intro, id: 'custom-2', data: { from: 'home-' + 'a'.repeat(32) } };
            const layout = [...defaultLayout, intro, lost];
            assert.equal((await save({ ...defaultSections, layout })).status, 400);
            assert.equal(await Page.count(), before);
            assert.equal((await guest('GET', url)).json.revision, 0);
        });

        it('잘못된 영역 이름은 저장하지 않는다', async () => {
            const [first, ...rest] = defaultLayout;
            for (const label of [null, true, ' ', '두\n줄', '<b>이름</b>', '가'.repeat(31)]) {
                const layout = [{ ...first, label }, ...rest];
                assert.equal((await save({ ...defaultSections, layout })).status, 400);
            }
            assert.equal(await Page.count({ where: { slug } }), 0);
        });

        it('기본 영역을 모두 숨겨도 내용은 남고 복사본은 원본 ID만 저장한다', async () => {
            const hidden = defaultLayout.map((item) => ({ ...item, hidden: true }));
            assert.equal((await save({ ...defaultSections, layout: hidden })).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout, hidden);

            const copies = defaultLayout.map(({ id }, i) => ({
                id: 'custom-' + (i + 1),
                source: id,
                width: 6,
                height: 120,
                frame: 'paper',
            }));
            const layout = [...hidden, ...copies];
            assert.equal((await save({ ...defaultSections, layout }, 1)).status, 200);
            const updated = structuredClone(defaultSections);
            updated.boards.title = '이번 주 공지';
            // 배치 필드 없이 기존 편집기에서 내용을 변경해도 복사본의 참조를 유지한다.
            assert.equal((await save(updated, 2)).status, 200);
            assert.deepEqual((await student('GET', url)).json.sections, { ...updated, layout });
            const editor = await admin('GET', url + '/edit');
            assert.deepEqual(JSON.parse(editor.json.content).layout, layout);

            const visible = hidden.map((item) => ({ ...item, hidden: false }));
            assert.equal((await save({ ...updated, layout: visible }, 3)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections, {
                ...updated,
                layout: defaultLayout,
            });
        });

        it('기본 영역 숨김 값과 복사 대상을 검증하고 자유 상자와 참조를 혼합하지 않는다', async () => {
            const copy = { id: 'custom-1', source: 'boards', width: 7, height: 90 };
            const canvas = { id: 'custom-2', width: 5, height: 90, boxes: [headline] };
            const sections = { ...defaultSections, layout: [...defaultLayout, copy, canvas] };
            assert.equal((await save(sections)).status, 200);
            const [first, ...others] = defaultLayout;
            for (const layout of [
                [],
                [...defaultLayout, [copy]],
                ...[null, 'true', 1, [], {}].map((hidden) => [{ ...first, hidden }, ...others]),
                [{ ...first, source: 'boards' }, ...others],
                [...defaultLayout, { ...canvas, hidden: true }],
                [...defaultLayout, { ...copy, hidden: false }],
                [...defaultLayout, { ...copy, boxes: [] }],
                [...defaultLayout, { ...copy, boxes: [headline] }],
                [...defaultLayout, { ...copy, source: canvas.id }, canvas],
                [...defaultLayout, copy, { ...copy, id: canvas.id, source: copy.id }],
                ...[undefined, null, '', 1, ['boards'], {}, 'other', copy.id].map((source) => [
                    ...defaultLayout,
                    { ...copy, source },
                ]),
            ])
                assert.equal((await save({ ...sections, layout }, 1)).status, 400);
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 1 });
        });

        it('비율 잠금과 고정 높이를 저장하고 해제하면 기존 최소 높이로 돌아간다', async () => {
            const layout = structuredClone(defaultLayout);
            layout[0].ratio = [16, 9];
            Object.assign(layout[1], { height: 1, fixed: true });
            layout.push(
                { id: 'custom-1', width: 8, height: 0, boxes: [headline], ratio: [2500, 10000] },
                { id: 'custom-2', width: 4, height: 40, source: 'intro', ratio: [10000, 625] },
            );
            const saved = await save({ ...defaultSections, layout });
            assert.equal(saved.status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout, layout);
            const editor = await admin('GET', url + '/edit');
            assert.deepEqual(JSON.parse(editor.json.content).layout, layout);

            const [canvas, copy] = layout.slice(-2);
            delete canvas.ratio;
            delete copy.ratio;
            Object.assign(canvas, { height: 1200, fixed: true });
            Object.assign(copy, { height: 250, fixed: true });
            assert.equal((await save({ ...defaultSections, layout }, 1)).status, 200);
            assert.deepEqual((await student('GET', url)).json.sections.layout, layout);

            const unlocked = layout.map(({ ratio, fixed, ...area }) => area);
            const explicit = unlocked.map((area) => ({ ...area, fixed: false }));
            assert.equal((await save({ ...defaultSections, layout: explicit }, 2)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout, unlocked);
        });

        it('범위 밖 비율·잘못된 잠금 값·비율과 고정 높이 중복은 저장하지 않는다', async () => {
            const [first, ...others] = defaultLayout;
            const sections = { ...defaultSections, layout: defaultLayout };
            assert.equal((await save(sections)).status, 200);
            const invalidRatios = [
                null,
                false,
                '16:9',
                {},
                [],
                [1],
                [1, 1, 1],
                [true, 1],
                [1, '2'],
                [0, 1],
                [-1, -1],
                [1, 0],
                [1.5, 1],
                [1, 2.5],
                [1, 5],
                [17, 1],
                [10001, 10000],
                [10000, 10001],
            ];
            for (const change of [
                ...invalidRatios.map((ratio) => ({ ratio })),
                ...[null, 1, 'true', []].map((fixed) => ({ fixed, height: 1 })),
                { fixed: true, height: 0 },
                { fixed: true, height: 1, ratio: [1, 1] },
            ]) {
                const layout = [{ ...first, ...change }, ...others];
                assert.equal((await save({ ...sections, layout }, 1)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 1 });
        });

        it('같은 위치에 겹친 영역의 순서와 좌표를 유지하고 다시 일반 배치로 전환한다', async () => {
            const custom = {
                id: 'custom-1',
                width: 6,
                height: 180,
                frame: 'line',
                boxes: [headline],
            };
            const grid = [...defaultLayout, custom];
            const layout = grid.map((area) => ({
                ...area,
                position: { x: 7500, y: 30000, width: 2500 },
            }));
            layout[0].position = { x: 0, y: 0, width: 10000 };
            layout.reverse();
            assert.equal((await save({ ...defaultSections, layout: grid })).status, 200);
            assert.equal((await save({ ...defaultSections, layout }, 1)).status, 200);
            assert.deepEqual((await student('GET', url)).json.sections.layout, layout);
            const editor = await admin('GET', url + '/edit');
            assert.deepEqual(JSON.parse(editor.json.content).layout, layout);
            assert.equal((await save({ ...defaultSections, layout: grid }, 2)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout, grid);
        });

        it('여백 배치는 7%까지 줄이고 일반 배치로 전환하면 기존 25% 제한을 적용한다', async () => {
            const wide = { x: 9300, y: 85, width: 700, wide: true };
            assert.equal(minRegionWidth(wide), 700);
            assert.equal(minRegionWidth(), 2500);
            const layout = defaultLayout.map((item) => ({ ...item, position: wide }));
            assert.equal((await save({ ...defaultSections, layout })).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections.layout, layout);
            const first = (await admin('GET', url + '/edit')).json;
            assert.deepEqual(JSON.parse(first.content).layout, layout);

            const narrow = layout.map((item) => ({ ...item, position: { ...wide, wide: false } }));
            assert.equal((await save({ ...defaultSections, layout: narrow }, 1)).status, 400);
            const normal = defaultLayout.map((item) => ({
                ...item,
                position: { x: 7500, y: 85, width: 2500 },
            }));
            const explicit = structuredClone(normal);
            explicit[0].position.wide = false;
            assert.equal((await save({ ...defaultSections, layout: explicit }, 1)).status, 200);
            assert.deepEqual((await student('GET', url)).json.sections.layout, normal);
        });

        it('좌우 여백 설정의 혼합·잘못된 값·너비와 좌표 초과는 저장본을 바꾸지 않는다', async () => {
            const position = { x: 0, y: 23, width: 5000, wide: true };
            const layout = defaultLayout.map((area) => ({ ...area, position }));
            const sections = { ...defaultSections, layout };
            assert.equal((await save(sections)).status, 200);
            for (const change of [
                ...[undefined, false, null, 1, 'true', [], {}].map((wide) => ({ wide })),
                { width: 699 },
                { x: 9301, width: 700 },
                { x: -1 },
            ]) {
                const invalid = [...layout];
                invalid[1] = { ...invalid[1], position: { ...position, ...change } };
                assert.equal((await save({ ...sections, layout: invalid }, 1)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 1 });
        });

        it('본문·양쪽·헤더·푸터 위치와 겹침·안내선·잠금을 저장하고 이전 설정도 유지한다', async () => {
            const zones = ['main', 'left', 'right', 'header', 'footer'];
            const layout = defaultLayout.map((item, i) => ({
                ...item,
                position: { x: 9300, y: 0, width: 700, zone: zones[i] },
            }));
            layout[0].position = {
                ...layout[0].position,
                y: -1200,
                overlap: true,
                guides: false,
                lockMove: true,
                lockSize: false,
            };
            layout[1].position.overlap = false;
            const sections = { ...defaultSections, layout, margins: { bodyHeight: 1500 } };
            assert.equal((await save(sections)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections, sections);
            const editor = await admin('GET', url + '/edit');
            assert.deepEqual(JSON.parse(editor.json.content), sections);
            assert.equal((await save(defaultSections, 1)).status, 200);
            assert.deepEqual((await guest('GET', url)).json.sections, sections);
        });

        it('잘못된 좌표·임의 겹침 순서·배치 방식 혼합을 거부하고 저장본을 보존한다', async () => {
            const position = { x: 0, y: 0, width: 5000 };
            const layout = defaultLayout.map((area) => ({ ...area, position }));
            assert.equal((await save({ ...defaultSections, layout })).status, 200);
            const invalidPositions = [
                null,
                { x: 0, y: 0 },
                { ...position, x: -1 },
                { ...position, x: 5001 },
                { ...position, x: 0.5 },
                { ...position, width: 2499 },
                { ...position, width: 10001 },
                { ...position, width: '5000' },
                { ...position, y: -1 },
                { ...position, y: 30001 },
                { ...position, y: 1.5 },
                { ...position, zIndex: 1 },
                { ...position, zone: 'side' },
                { ...position, zone: null },
                { ...position, zone: 'main', width: 2499 },
                { ...position, zone: 'header', width: 699 },
                { ...position, zone: 'left', y: -1 },
                { ...position, overlap: true, y: -1201 },
                { ...position, overlap: true, x: -1 },
                { ...position, overlap: true, x: 5001 },
                { ...position, overlap: false, y: -1 },
                { ...position, overlap: 'true' },
                { ...position, guides: 0 },
                { ...position, lockMove: null },
                { ...position, lockSize: 'false' },
            ];
            for (const first of [
                defaultLayout[0],
                { ...layout[0], zIndex: 1 },
                ...invalidPositions.map((value) => ({ ...layout[0], position: value })),
            ]) {
                const invalid = [first, ...layout.slice(1)];
                assert.equal((await save({ ...defaultSections, layout: invalid }, 1)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, {
                sections: { ...defaultSections, layout },
                revision: 1,
            });
        });

        it('기본 영역 누락·중복, 범위 밖 크기, 잘못된 객체·사진은 기존 배치를 바꾸지 못한다', async () => {
            const custom = { id: 'custom-1', width: 6, height: 0, boxes: [headline] };
            const layout = [...defaultLayout, custom];
            assert.equal((await save({ ...defaultSections, layout })).status, 200);
            const invalidChanges = [
                { id: 'custom-9' },
                { width: 3 },
                { width: 13 },
                { width: '6' },
                { height: -1 },
                { height: 1201 },
                { height: 1.5 },
                { frame: 'other' },
                { frame: null },
                { boxes: [] },
                { boxes: [photo] },
                { boxes: [{ ...headline, link: { to: '/manager', newTab: false } }] },
            ];
            for (const invalid of [
                null,
                layout.slice(1),
                [...layout, custom],
                [...layout, defaultLayout[0]],
                [{ ...defaultLayout[0], boxes: [headline] }, ...layout.slice(1)],
                [{ ...defaultLayout[0], frame: 'other' }, ...layout.slice(1)],
                ...invalidChanges.map((changes) => [...defaultLayout, { ...custom, ...changes }]),
            ]) {
                assert.equal((await save({ ...defaultSections, layout: invalid }, 1)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, {
                sections: { ...defaultSections, layout },
                revision: 1,
            });
        });

        it('자유 영역과 복사본은 서로 다른 번호로 합쳐서 최대 8개까지 배치한다', () => {
            const layout = [...defaultLayout];
            for (let i = 1; i <= maxCustomSections; i++) {
                layout.push({ id: 'custom-' + i, width: 6, height: 0, boxes: [headline] });
            }
            assert.deepEqual(validateLayout(layout), layout);
            assert.throws(() => validateLayout([...layout, layout.at(-1)]));
            layout[defaultLayout.length] = {
                id: 'custom-1',
                width: 6,
                height: 0,
                source: 'courses',
            };
            assert.deepEqual(validateLayout(layout), layout);
            assert.throws(() => validateLayout([...layout, { ...layout.at(-1), id: 'custom-9' }]));
        });

        it('사진·순서·표시 개수를 저장하고 기존 홈 본문과 별개로 버전을 검사한다', async () => {
            const original = (await admin('GET', '/pages/home/edit')).json;
            const { json: image } = await admin('POST', '/pages/media', upload(png));
            const sections = structuredClone(defaultSections);
            sections.banners.reverse();
            sections.banners[0].image = image.url;
            sections.banners[1].image = image.url;
            sections.autoPlay = false;
            sections.shortcuts.reverse();
            sections.shortcuts[0].label = '학원 소식';
            sections.courses.limit = 3;
            sections.boards.title = '주요 공지';
            assert.equal((await save(sections)).status, 200);
            assert.equal((await save(defaultSections)).status, 409);
            assert.deepEqual((await student('GET', url)).json, { sections, revision: 1 });
            assert.deepEqual((await admin('GET', '/pages/home/edit')).json, original);
            sections.banners.pop();
            assert.equal((await save(sections, 1)).status, 200);
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 2 });
        });

        it('이전 배너는 DB를 수정하지 않고 7초·자동 넘김·현재 탭으로 표시한다', async () => {
            const old = structuredClone(defaultSections);
            old.autoPlay = false;
            for (const item of old.banners) {
                delete item.seconds;
                delete item.autoAdvance;
                delete item.newTab;
            }
            const content = JSON.stringify(old);
            await Page.create({
                slug,
                title: '메인 영역',
                content,
                html: '',
                status: 'publish',
                revision: 3,
            });
            const result = await guest('GET', url);
            assert.equal(result.json.revision, 3);
            assert.equal(result.json.sections.autoPlay, false);
            const [first] = result.json.sections.banners;
            assert.equal(first.seconds, 7);
            assert.equal(first.autoAdvance, true);
            assert.equal(first.newTab, false);
            assert.equal(Object.hasOwn(first, 'boxes'), false);
            assert.equal((await Page.findByPk(slug)).content, content);
            assert.equal((await save(old, 3)).status, 200);
            assert.deepEqual((await student('GET', url)).json.sections, result.json.sections);
        });

        const cta = {
            ...headline,
            kind: 'button',
            text: defaultSections.banners[0].button,
            x: 1020,
            y: 375,
            width: 160,
            height: 46,
            font: 'sans',
            size: 16,
            align: 'center',
            underline: false,
            color: '#ffffff',
            highlight: '#142031',
        };

        it('배너 안의 여러 줄 글·버튼 위치와 서식을 저장하고 기존 배너는 그대로 둔다', async () => {
            const sections = structuredClone(defaultSections);
            sections.banners[0].boxes = [
                headline,
                { ...headline, y: 200, font: 'mono', size: 12, italic: true, align: 'right' },
                cta,
            ];
            const saved = await save(sections);
            assert.equal(saved.status, 200);
            assert.deepEqual(JSON.parse(saved.json.content), sections);
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 1 });
            assert.equal((await save(defaultSections, 1)).status, 200);
            assert.deepEqual((await student('GET', url)).json.sections, defaultSections);
        });

        it('영역 밖으로 늘린 사진과 글의 원본 크기·좌표를 저장하고 그대로 공개한다', async () => {
            const { json: image } = await admin('POST', '/pages/media', upload(png));
            const sections = structuredClone(defaultSections);
            sections.banners[0].boxes = [
                { ...photo, image: image.url, x: -80, y: -120, width: 1400, height: 700 },
                { ...headline, x: 401, y: 222 },
                { ...cta, rotation: 45 },
            ];
            const saved = await save(sections);
            assert.equal(saved.status, 200);
            assert.deepEqual(JSON.parse(saved.json.content), sections);
            assert.deepEqual((await guest('GET', url)).json.sections, sections);
        });

        it('사진 표시 방식·글·버튼 순서·개별 링크를 그대로 저장하고 다시 연다', async () => {
            const { json: image } = await admin('POST', '/pages/media', upload(png));
            const sections = structuredClone(defaultSections);
            const [first, second] = sections.banners;
            first.image = image.url;
            first.boxes = [
                { ...photo, image: image.url, fit: 'cover', link: { to: '#intro', newTab: false } },
                { ...headline, link: null },
                cta,
            ];
            second.to = null;
            second.boxes = [
                { ...headline, link: { to: '/courses/3', newTab: false } },
                { ...photo, image: image.url, fit: 'contain' },
                { ...cta, text: second.button, link: { to: 'https://example.org', newTab: true } },
            ];
            assert.equal((await save(sections)).status, 200);
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 1 });
            const draft = await admin('GET', url + '/edit');
            assert.deepEqual(JSON.parse(draft.json.content), sections);

            first.boxes.reverse();
            assert.equal((await save(sections, 1)).status, 200);
            assert.deepEqual((await student('GET', url)).json, { sections, revision: 2 });
        });

        it('등록되지 않은 상자 사진이나 잘못된 개별 링크로 기존 배너를 덮어쓰지 않는다', async () => {
            const sections = structuredClone(defaultSections);
            assert.equal((await save(defaultSections)).status, 200);
            for (const boxes of [
                [cta, photo],
                [cta, { ...headline, link: { to: '#boards', newTab: true } }],
                [{ ...cta, link: { to: '/manager', newTab: false } }],
                [cta, { ...photo, image: 'qna' }],
            ]) {
                sections.banners[0].boxes = boxes;
                assert.equal((await save(sections, 1)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, {
                sections: defaultSections,
                revision: 1,
            });
        });

        it('본문 기본 사진은 배너 배경과 배너 사진 상자에 사용할 수 없다', async () => {
            const sections = structuredClone(defaultSections);
            for (const image of ['textbooks', 'questions']) {
                sections.banners[0] = { ...defaultSections.banners[0], image };
                assert.equal((await save(sections)).status, 400);
                sections.banners[0] = {
                    ...defaultSections.banners[0],
                    boxes: [cta, { ...photo, image }],
                };
                assert.equal((await save(sections)).status, 400);
            }
        });

        it('사진은 보관함 경로·한 줄 설명·위치·회전·링크·표시 방식만 허용한다', () => {
            const legacy = {
                ...photo,
                image: '/wp-content/uploads/2026/11/class.jpg',
                alt: '가'.repeat(80),
                link: null,
            };
            assert.deepEqual(validateBoxes([cta, legacy], cta.text), [cta, legacy]);
            for (const changes of [
                { image: '' },
                { image: 'qna' },
                { image: 'https://example.org/photo.jpg' },
                { image: '/wp-content/uploads/../class.jpg' },
                { image: '/api/pages/media/file.png' },
                { alt: undefined },
                { alt: ' ' },
                { alt: '가'.repeat(81) },
                { alt: '수업\n사진' },
                { alt: '<b>사진</b>' },
                { x: -1000 },
                { rotation: 361 },
                { borderStyle: 'solid' },
                { fillOpacity: 30 },
                { highlight: 'transparent' },
                { fit: 'stretch' },
                { text: '사진' },
            ])
                assert.throws(() => validateBoxes([cta, { ...photo, ...changes }], cta.text));
        });

        it('개별 링크에도 배너의 주소와 새 탭 규칙을 적용한다', () => {
            for (const link of [
                false,
                '/courses',
                { to: null, newTab: false },
                { to: '/courses' },
                { to: '/boards', newTab: 1 },
                { to: '#courses', newTab: true },
                { to: '/courses', newTab: false, extra: true },
                { to: 'https://user:pass@example.org', newTab: false },
            ])
                assert.throws(() => validateBoxes([cta, { ...photo, link }], cta.text));
        });

        it('기존 상자에는 속성을 추가하지 않고 회전·테두리·채우기 설정만 보존한다', async () => {
            assert.deepEqual(appearanceDefaults, {
                rotation: 0,
                borderStyle: 'none',
                borderWidth: 2,
                borderColor: '#163966',
                fillOpacity: 100,
            });
            const sections = structuredClone(defaultSections);
            const tilted = {
                ...headline,
                x: 200,
                y: 100,
                rotation: -10,
                borderStyle: 'dashed',
                borderWidth: 6,
                borderColor: '#0aB193',
                highlight: '#FFE788',
                fillOpacity: 35,
            };
            sections.banners[0].boxes = [headline, tilted, { ...cta, borderStyle: 'dotted' }];
            const saved = await save(sections);
            assert.equal(saved.status, 200);
            assert.deepEqual(JSON.parse(saved.json.content), sections);
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 1 });
        });

        it('회전한 상자가 배너 안에 있거나 일부가 잘려도 허용한다', () => {
            const left = { ...headline, x: -60, y: 60, width: 180, height: 60, rotation: 90 };
            const top = { ...headline, x: 60, y: -60, width: 60, height: 180, rotation: -90 };
            const bottomRight = { ...left, x: 1060, y: 301, rotation: 270 };
            assert.deepEqual(boxBounds(left), { x: 0, y: 0, width: 60, height: 180 });
            assert.deepEqual(boxBounds(top), { x: 0, y: 0, width: 180, height: 60 });
            assert.deepEqual(boxBounds(bottomRight), { x: 1120, y: 241, width: 60, height: 180 });
            for (const box of [left, top, bottomRight]) {
                assert.ok(fitsCanvas(box));
                assert.deepEqual(validateBoxes([box, cta], cta.text), [box, cta]);
            }
            for (const box of [
                { ...left, x: -61 },
                { ...top, y: -61 },
                { ...bottomRight, x: 1061 },
                { ...bottomRight, y: 302 },
            ]) {
                assert.equal(fitsCanvas(box), false);
                assert.deepEqual(validateBoxes([box, cta], cta.text), [box, cta]);
            }
            const diagonal = boxBounds({ x: 150, y: 145, width: 100, height: 60, rotation: 45 });
            assert.ok(Math.abs(diagonal.width - 80 * Math.SQRT2) < 1e-9);
            assert.ok(Math.abs(diagonal.height - diagonal.width) < 1e-9);
            assert.equal(diagonal.x + diagonal.width / 2, 200);
            assert.equal(diagonal.y + diagonal.height / 2, 175);
        });

        it('회전·선 굵기·불투명도의 양 끝값을 허용하고 잘못된 속성은 거절한다', () => {
            for (const style of [
                { rotation: -360, borderWidth: 1, fillOpacity: 0, borderStyle: 'solid' },
                { rotation: 360, borderWidth: 6, fillOpacity: 100, borderStyle: 'none' },
            ]) {
                const boxes = [{ ...cta, ...style }];
                assert.deepEqual(validateBoxes(boxes, cta.text), boxes);
            }
            for (const style of [
                { rotation: -361 },
                { rotation: 361 },
                { rotation: 0.1 },
                { rotation: '0' },
                { borderStyle: 'double' },
                { borderColor: '#abc' },
                { borderColor: 'transparent' },
                { borderWidth: 0 },
                { borderWidth: 7 },
                { borderWidth: 1.5 },
                { fillOpacity: -1 },
                { fillOpacity: 101 },
                { fillOpacity: 2.5 },
                { fillOpacity: null },
                { fillColor: '#ffffff' },
                { x: 300, y: -150, width: 60, height: 843, rotation: 90 },
            ])
                assert.throws(() => validateBoxes([{ ...cta, ...style }], cta.text));
        });

        it('버튼 추가·삭제·문구 불일치와 잘못된 상자 설정을 거부한다', async () => {
            const sections = structuredClone(defaultSections);
            for (const boxes of [
                null,
                [],
                [headline],
                [cta, cta],
                [{ ...cta, text: '다른 버튼' }],
                [headline, { ...cta, to: '/manager' }],
                [cta, { ...headline, x: 1180 }],
                [{ ...cta, x: 1230, rotation: 45 }],
                [{ ...cta, borderWidth: 0 }],
                [{ ...cta, fillOpacity: 101 }],
                [cta, { ...headline, text: '<b>제목</b>' }],
            ]) {
                sections.banners[0].boxes = boxes;
                const response = await save(sections);
                assert.equal(response.status, 400);
                assert.match(response.json.message, /^1번 배너/);
            }
            assert.equal((await guest('GET', url)).json.revision, 0);
        });

        it('상자 개수·좌표·문구와 서식의 경계를 검사한다', () => {
            const small = { ...headline, text: '가'.repeat(180), width: 32, height: 16 };
            const full = [cta, ...Array(15).fill(small)];
            assert.equal(validateBoxes(full, cta.text).length, 16);
            assert.throws(() => validateBoxes([...full, small], cta.text));
            for (const text of ['가'.repeat(15), '첫째\n둘째'])
                assert.throws(() => validateBoxes([{ ...cta, text }], text));
            const { font, ...noFont } = headline;
            assert.throws(() => validateBoxes([cta, noFont], cta.text));
            for (const changes of [
                { kind: 'link' },
                { text: '  ' },
                { text: '가'.repeat(181) },
                { x: -headline.width },
                { y: 421 },
                { width: 31 },
                { height: 15 },
                { x: 0.5 },
                { size: 11 },
                { size: 97 },
                { size: 12.5 },
                { font: 'unknown' },
                { bold: 1 },
                { italic: 'false' },
                { underline: null },
                { align: 'start' },
                { color: 'red' },
                { highlight: 'url(x)' },
            ])
                assert.throws(() => validateBoxes([cta, { ...headline, ...changes }], cta.text));
        });

        it('배너별 시간·수동 전환·새 탭과 메인 내 이동을 저장한다', async () => {
            const sections = structuredClone(defaultSections);
            const [first, second] = sections.banners;
            Object.assign(first, {
                seconds: 1,
                autoAdvance: false,
                newTab: true,
                to: 'https://example.org/math?grade=1#intro',
            });
            Object.assign(second, { seconds: 300, to: '#courses' });
            assert.equal((await save(sections)).status, 200);
            assert.deepEqual((await guest('GET', url)).json, { sections, revision: 1 });
            for (const to of [
                '#shortcuts',
                '#courses',
                '#boards',
                '#intro',
                '/courses/3',
                '/courses/3/lectures/5',
                '/boards?boardId=9',
            ])
                assert.equal(bannerDestination(to), to);
        });

        it('잘못된 선택은 배너 번호와 함께 거절하고 바로가기 링크 범위는 유지한다', async () => {
            const { banners, shortcuts } = defaultSections;
            for (const changes of [
                { seconds: 0 },
                { seconds: 301 },
                { seconds: 1.5 },
                { seconds: '7' },
                { autoAdvance: null },
                { newTab: 1 },
                { to: '' },
                { to: undefined },
                { to: null, newTab: undefined },
                { to: null, newTab: true },
                { to: '#intro', newTab: true },
                { to: 'https://user:pass@example.org' },
            ]) {
                const response = await save({
                    ...defaultSections,
                    banners: [banners[0], { ...banners[1], ...changes }],
                });
                assert.equal(response.status, 400);
                assert.match(response.json.message, /^2번 배너/);
            }
            for (const to of [
                '#other',
                '/courses/0',
                '/courses/1/lectures/-1',
                '/boards?boardId=2&other=1',
                '//example.org',
                'http://example.org',
                'https:///example.org',
                'https://@example.org',
                'https://example.org/a b',
                'https://example.org/\\path',
                'https://example.org/\npath',
            ])
                assert.throws(() => bannerDestination(to));
            const external = { ...shortcuts[0], to: 'https://example.org' };
            assert.equal(
                (await save({ ...defaultSections, shortcuts: [external, ...shortcuts.slice(1)] }))
                    .status,
                400,
            );
            assert.equal((await guest('GET', url)).json.revision, 0);
        });

        it('잘못된 배너·이동 경로·사진·바로가기·목록은 덮어쓰지 않는다', async () => {
            const { banners, courses, shortcuts } = defaultSections;
            const slide = (changes) => ({ banners: [{ ...banners[0], ...changes }] });
            assert.equal((await save(defaultSections)).status, 200);
            for (const changes of [
                { banners: [] },
                { banners: Array(maxBanners + 1).fill(banners[0]) },
                slide({ title: ' ' }),
                slide({ title: '가'.repeat(textLimits.title + 1) }),
                slide({ text: '<b>공통수학</b>' }),
                slide({ to: '/manager' }),
                slide({ to: 'http://example.org' }),
                slide({ image: 'https://example.org/book.png' }),
                slide({ image: '/api/pages/media/' + randomUUID() + '.png' }),
                slide({ extraButton: '버튼' }),
                { shortcuts: shortcuts.map(() => shortcuts[0]) },
                { courses: { ...courses, limit: 5 } },
                { boards: { title: '공지', limit: 0 } },
                { autoPlay: 'true' },
            ]) {
                assert.equal((await save({ ...defaultSections, ...changes }, 1)).status, 400);
            }
            assert.deepEqual((await guest('GET', url)).json, {
                sections: defaultSections,
                revision: 1,
            });
        });

        it('미발행 상태의 설정과 원문을 공개 응답에 포함하지 않는다', async () => {
            await Page.create({
                slug,
                title: '메인 영역',
                content: '비공개',
                html: '',
                status: 'private',
                revision: 1,
            });
            const result = await guest('GET', url);
            assert.equal(result.status, 404);
            assert.ok(!JSON.stringify(result.json).includes('비공개'));
        });
    });
});
