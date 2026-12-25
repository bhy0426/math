const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
require('./database-env');
const { Page, PageImage, sequelize } = require('../src/models');
const { importPages } = require('../scripts/import-page-archive');
const { pageTitles } = require('../src/modules/pages/service');
const { serveLegacyImages } = require('../src/modules/pages/legacy-media');

describe('기존 페이지·이미지 보관본 이관', function () {
    const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXGsAAAAASUVORK5CYII=',
        'base64',
    );
    const relative = '2026/12/math.png';
    const url = '/wp-content/uploads/' + relative;
    const id = 9101;
    const slugs = ['home', 'info', 'courses', 'boards', 'login', 'register'];
    let dir, source, dest, snapshot;

    before(async function () {
        assert.equal(sequelize.config.database, 'mathsite_test');
        assert.ok(['localhost', '127.0.0.1'].includes(sequelize.config.host));
        await Page.sync();
        await PageImage.sync();
    });
    async function clearFixture() {
        // 검증 명령은 대상 테이블 전체를 대조한다. 격리 테스트 DB에서 빈 보관함으로 시작한다.
        await Page.destroy({ where: {} });
        await PageImage.destroy({ where: {} });
    }
    beforeEach(async function () {
        await clearFixture();
        dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mathsite-pages-import-'));
        source = path.join(dir, 'source');
        dest = path.join(dir, 'copied');
        await fs.mkdir(path.dirname(path.join(source, relative)), { recursive: true });
        await fs.writeFile(path.join(source, relative), png);
        snapshot = {
            version: 1,
            pages: slugs.map((slug, i) => ({
                slug,
                title: slug,
                content: '<!-- wp:paragraph --><p>원문</p><!-- /wp:paragraph -->',
                html: '<p>공개 본문</p>',
                status: ['publish', 'draft', 'private'][i % 3],
            })),
            images: [
                {
                    id,
                    url,
                    alt: '대체 문구',
                    caption: '캡션',
                    title: '칠판',
                    mime: 'image/png',
                    width: 1,
                    height: 1,
                    sizes: { thumbnail: { url, width: 1, height: 1 } },
                },
            ],
            files: { [relative]: createHash('sha256').update(png).digest('hex') },
        };
    });
    afterEach(async function () {
        await clearFixture();
        await fs.rm(dir, { recursive: true, force: true });
    });
    after(async () => sequelize.close());

    it('기본 명령은 원본 체크섬만 확인하고 DB와 파일을 쓰지 않는다', async function () {
        assert.deepEqual(await importPages(snapshot, source, { destination: dest }), {
            pages: 6,
            images: 1,
            files: 1,
        });
        assert.equal(await Page.count({ where: { slug: slugs } }), 0);
        await assert.rejects(fs.stat(dest), { code: 'ENOENT' });
    });

    it('현재 전체 목록도 허용하고 누락·중복·알 수 없는 페이지는 거절한다', async function () {
        const pages = Object.keys(pageTitles).map((slug) => ({ ...snapshot.pages[0], slug }));
        const totals = await importPages({ ...snapshot, pages }, source, { destination: dest });
        assert.equal(totals.pages, pages.length);
        const old = snapshot.pages;
        for (const invalid of [
            old.slice(1),
            [...old.slice(1), old[1]],
            [...old, { ...old[0], slug: 'unknown' }],
            [...pages.slice(1), pages[1]],
        ]) {
            await assert.rejects(
                importPages({ ...snapshot, pages: invalid }, source),
                /각각 한 번/,
            );
        }
    });

    it('원문·공개 상태·기존 사진 주소와 번호를 유지하고 같은 원본을 두 번 이관할 수 있다', async function () {
        await importPages(snapshot, source, { apply: true, destination: dest });
        await importPages(snapshot, source, { apply: true, destination: dest });
        await importPages(snapshot, source, { verify: true, destination: dest });
        assert.equal(await Page.count({ where: { slug: slugs } }), 6);
        assert.equal((await Page.findByPk('home')).content, snapshot.pages[0].content);
        assert.equal((await Page.findByPk('courses')).status, 'private');
        assert.equal((await Page.findByPk('info')).status, 'draft');
        assert.equal((await PageImage.findByPk(id)).sizes.thumbnail.url, url);
        const app = express();
        app.use('/wp-content/uploads', serveLegacyImages(dest));
        const server = await new Promise((resolve) => {
            const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
        });
        try {
            const base = 'http://127.0.0.1:' + server.address().port;
            const response = await fetch(base + url);
            assert.equal(response.status, 200);
            assert.match(response.headers.get('content-type'), /^image\/png/);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
            assert.equal((await fetch(base + '/wp-content/uploads/.source-sha256')).status, 404);
        } finally {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    it('새 편집과 충돌하면 이전 페이지 추가도 롤백하고 원본과 대상 파일을 보존한다', async function () {
        await Page.create({ ...snapshot.pages.at(-1), title: '먼저 저장한 제목', revision: 2 });
        await assert.rejects(
            importPages(snapshot, source, { apply: true, destination: dest }),
            /덮어쓰지/,
        );
        assert.equal(await Page.count({ where: { slug: slugs } }), 1);
        assert.equal((await Page.findByPk('register')).title, '먼저 저장한 제목');
        assert.equal(await PageImage.count({ where: { id } }), 0);
        await assert.rejects(fs.stat(dest), { code: 'ENOENT' });
        assert.deepEqual(await fs.readFile(path.join(source, relative)), png);
    });

    it('변조된 이미지 또는 빠진 크기별 파일을 감지하고 이관을 중단한다', async function () {
        await fs.writeFile(path.join(source, relative), 'changed');
        await assert.rejects(
            importPages(snapshot, source, { apply: true, destination: dest }),
            /변경/,
        );
        snapshot.images[0].sizes.thumbnail.url = '/wp-content/uploads/missing.png';
        await assert.rejects(importPages(snapshot, source), /목록에 없습니다/);
        assert.equal(await Page.count({ where: { slug: slugs } }), 0);
    });
});
