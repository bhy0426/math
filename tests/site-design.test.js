const assert = require('node:assert/strict');

describe('공통 헤더와 배너별 디자인', function () {
    let site, home, request, setOption, colors;
    before(async () => {
        site = (await import('../shared/page-layouts.mjs')).globalLayout;
        home = await import('../shared/home-sections.mjs');
        ({ setOption } = await import('../shared/site-design.mjs'));
        request = (await import('../client/src/shared/layout-editor/layout-document.mjs'))
            .layoutRequest;
        colors = (await import('../client/src/pages/home/banner-design.mjs')).bannerColors;
    });
    it('자유 배치의 공통 위치와 개별 위치를 분리하고 표시 범위와 좌표 한계를 검사한다', async () => {
        const { studyDefaults, placementFor } = await import('../shared/site-objects.mjs');
        const place = {
            slot: 'free',
            x: 310,
            y: 46,
            width: 1750,
            height: 427,
            side: 'left',
            rail: 184,
        };
        const study = {
            ...studyDefaults,
            place,
            positions: { boards: { ...place, x: 6200, height: 366 } },
        };
        const validate = (patch) =>
            site.validate({
                margins: null,
                objects: { study: { ...study, place: { ...place, ...patch } } },
            }).objects.study;
        assert.deepEqual(placementFor(validate({ y: 78 }), 'courses'), { ...place, y: 78 });
        assert.deepEqual(placementFor(validate({ y: 78 }), 'boards'), study.positions.boards);
        assert.equal(placementFor(validate({}), 'home'), null);
        for (const invalid of [
            { x: -1 },
            { x: 9000 },
            { y: 30001 },
            { width: 0 },
            { height: 1201 },
            { height: 4.5 },
            { rail: 900 },
            { side: 'top' },
            { extra: true },
        ]) {
            assert.throws(() => validate(invalid));
        }
    });
    it('공유 객체는 공통 위치를 따르고 지정된 페이지만 별도로 배치한다', async () => {
        const { studyDefaults, placementFor, blockDefaults } =
            await import('../shared/site-objects.mjs');
        const study = {
            mobile: true,
            ...studyDefaults,
            positions: { boards: { slot: 'right', width: 190, top: 16 } },
        };
        const objects = {
            study,
            menu: { main: ['info', 'courses'], sub: ['teacher', 'qna'], trigger: 'click' },
            footer: { parts: { copyright: { text: '학원' } } },
        };
        const doc = { margins: null, objects };
        assert.deepEqual(site.validate(doc), doc);
        assert.equal(placementFor(study, 'courses').slot, 'left');
        assert.equal(placementFor(study, 'boards').slot, 'right');
        assert.equal(placementFor(study, 'home'), null);
        const block = {
            ...blockDefaults,
            id: 'block-a',
            name: '안내',
            boxes: [
                {
                    kind: 'image',
                    image: 'shortcut-teacher',
                    alt: '강사 소개',
                    x: 12,
                    y: 15,
                    width: 120,
                    height: 120,
                },
            ],
        };
        const valid = { ...doc, objects: { blocks: [block] } };
        assert.equal(site.validate(valid).objects.blocks.length, 1);
        for (const invalid of [
            { study: { ...study, pages: ['admin'] } },
            { study: { ...study, positions: { boards: { slot: 'right', width: 401, top: 0 } } } },
            { menu: { ...objects.menu, trigger: 'script' } },
            { menu: { ...objects.menu, sub: ['qna', 'qna'] } },
            { blocks: [block, block] },
            { blocks: [{ ...block, place: { ...block.place, x: 100 } }] },
            { brand: { parts: { logo: { image: 'https://outside.test/a.jpg' } } } },
        ])
            assert.throws(() => site.validate({ ...doc, objects: invalid }));
    });

    const paint = { color: '#fffabc', bg: '#273456' };
    const header = {
        background: '#ffffff',
        logoWidth: 160,
        height: 70,
        gap: 18,
        menus: {
            teacher: {
                normal: paint,
                hover: paint,
                pressed: paint,
                selected: paint,
                font: 'serif',
                weight: 600,
                padding: 8,
                spacing: -1,
            },
        },
    };
    const design = {
        transition: 'slide',
        duration: 600,
        indicator: 'number',
        indicatorColor: '#152938',
        activeColor: '#cc3344',
        cta: { normal: paint, hover: paint },
    };

    it('기존 설정은 그대로 읽고 헤더와 본문 여백을 따로 저장하고 초기화한다', () => {
        const save = (doc, key, value) => {
            const result = request(site, setOption(doc, key, value), 7);
            assert.equal(result.revision, 7);
            return JSON.parse(result.content);
        };
        assert.deepEqual(site.validate(site.initial), { margins: null });
        const first = save(site.initial, 'header', header);
        assert.deepEqual(first, { margins: null, header });
        const margins = { left: 0, right: 400 };
        const next = save(first, 'margins', margins);
        assert.deepEqual(next, { margins, header });
        assert.deepEqual(save(next, 'header', undefined), { margins });
        assert.deepEqual(save(next, 'margins', null), first);
        assert.equal(setOption({ menus: {} }, 'menus', undefined), undefined);
    });
    it('지원하지 않는 메뉴·URL·스타일·범위 밖 입력을 허용하지 않는다', () => {
        for (const value of [
            { gap: -1 },
            { logoWidth: 241 },
            { menus: { logout: { size: 15 } } },
            { menus: { info: { href: '/' } } },
            { menus: { courses: { hover: { bg: 'url(x)' } } } },
            { menus: { home: { font: 'bad' } } },
            JSON.parse('{"__proto__":{}}'),
        ]) {
            assert.throws(() => site.validate({ margins: null, header: value }));
        }
    });
    it('기존 배너와 사본의 시간·대상·반응형 구성을 보존하고 해당 장만 꾸민다', () => {
        const original = home.defaultSections;
        assert.deepEqual(home.validateSections(original), original);
        const item = { ...original.banners[0], design };
        const doc = { ...original, banners: [item, original.banners[1]] };
        assert.deepEqual(home.validateSections(doc), doc);
        const copy = {
            source: 'banners',
            id: 'custom-1',
            width: 12,
            height: 0,
            data: { banners: [item], autoPlay: false },
        };
        const layout = [...home.defaultLayout, copy];
        assert.deepEqual(home.validateLayout(layout), layout);
        assert.deepEqual(colors(item), design.cta);
        assert.equal(colors(original.banners[0]).normal.bg, '#211f1c');
        assert.equal(colors({ ...item, design: undefined, image: 'qna' }).hover.bg, '#064fbe');
    });
    it('전환 효과와 표시기, 버튼 스타일은 허용한 값만 저장한다', () => {
        for (const invalid of [
            { duration: 99 },
            { duration: 2001 },
            { duration: 300.5 },
            { transition: 'script' },
            { indicator: 'custom' },
            { indicatorColor: 'red' },
            { cta: { hover: { url: '/' } } },
            { cta: { normal: { color: 'url(x)' } } },
            null,
        ]) {
            const item = { ...home.defaultSections.banners[0], design: invalid };
            assert.throws(() =>
                home.validateSections({ ...home.defaultSections, banners: [item] }),
            );
        }
    });
});
