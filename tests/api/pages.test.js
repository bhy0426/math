// 안내 페이지·사진 API: /api/pages, /wp-content/uploads
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { describe, it, before, afterEach } = require('mocha');
const { Page, PageImage } = require('../../src/models');
const { base, client, login, freshData } = require('./context');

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
