const assert = require('node:assert/strict');
const { register } = require('node:module');
const { pathToFileURL } = require('node:url');

describe('페이지별 배치 규칙과 저장 대상 분리', function () {
    const layout = ['guide', 'lessons'].map((id) => ({ id, width: 12, height: 0 }));
    const schema = { requiredIds: ['guide', 'lessons'] };

    it('하위 페이지는 배치와 보관함에서 같은 필수 영역·표시 대상 규칙을 지킨다', async () => {
        const { pageLayouts } = await import('../shared/page-layouts.mjs');
        const { validateLibrary } = await import('../shared/editor-library.mjs');
        const slugs = new Set();
        for (const page of Object.values(pageLayouts)) {
            const { initial, defaultLayout, library, required, validate } = page;
            for (const slug of [page.slug, library.slug]) {
                assert.ok(slug.length <= 40 && !slugs.has(slug), slug);
                slugs.add(slug);
            }
            assert.deepEqual(validate(initial), initial);
            assert.throws(() => validate({ layout: defaultLayout.slice(1) }));
            assert.throws(() => validate({ layout: [...defaultLayout, defaultLayout[0]] }));
            for (const item of defaultLayout) {
                const change = (patch) =>
                    defaultLayout.map((r) => (r === item ? { ...r, ...patch } : r));
                const hidden = change({ hidden: true });
                const check = (layout) =>
                    validateLibrary(
                        { layouts: [{ name: '기본', layout }], frames: [] },
                        library.schema,
                    );
                assert.throws(() => validate({ layout: change({ audience: 'members' }) }));
                if (required.includes(item.id)) {
                    assert.throws(() => validate({ layout: hidden }));
                    assert.throws(() => check(hidden));
                } else {
                    assert.deepEqual(validate({ layout: hidden }).layout, hidden);
                    assert.deepEqual(check(hidden).layouts[0].layout, hidden);
                }
            }
        }
    });

    it('메인의 필수 영역을 요구하지 않고 다른 페이지의 배치는 섞이지 않는다', async () => {
        const { validateLibrary } = await import('../shared/editor-library.mjs');
        const { validateRegionLayout } = await import('../shared/region-layout.mjs');
        const { defaultLayout } = await import('../shared/home-sections.mjs');
        const archive = { layouts: [{ name: '안내와 목록', layout }], frames: [] };
        assert.deepEqual(validateLibrary(archive, schema), archive);
        assert.throws(() => validateLibrary(archive), /등록되지 않은 메인 영역/);
        assert.throws(() => validateRegionLayout(defaultLayout, schema));
        assert.throws(() => validateRegionLayout([layout[0]], schema));
        assert.throws(() =>
            validateRegionLayout([...layout, { id: 'deleteUser', width: 4, height: 0 }], schema),
        );
    });

    it('같은 저장·충돌 처리로 각 페이지의 주소, 수정 버전과 변경 항목을 구분한다', async () => {
        const { layoutPath, layoutRequest, compareSections, mergeSections } =
            await import('../client/src/shared/layout-editor/layout-document.mjs');
        const { homeConfig } = await import('../client/src/pages/home/home-config.mjs');
        const { validateRegionLayout } = await import('../shared/region-layout.mjs');
        const page = {
            slug: 'test-layout',
            title: '예시 배치',
            units: [
                ['안내', 'guide'],
                ['배치', 'layout'],
            ],
            validate: (doc) => ({
                guide: doc.guide,
                layout: validateRegionLayout(doc.layout, schema),
            }),
        };
        const base = { guide: '기존', layout };
        const mine = { ...base, guide: '새 안내' };
        const latest = { ...base, layout: [...layout].reverse() };
        assert.equal(layoutPath(page), '/pages/test-layout');
        assert.equal(layoutPath(homeConfig), '/pages/home-sections');
        const changes = compareSections(base, mine, latest, page.units);
        const merged = mergeSections(latest, mine, changes, {}, page.validate);
        const request = layoutRequest(page, merged, 2);
        assert.equal(request.title, page.title);
        assert.equal(request.revision, 2);
        assert.deepEqual(JSON.parse(request.content), { guide: mine.guide, layout: latest.layout });
        assert.throws(() => layoutRequest(homeConfig, merged, 2));
    });

    it('기존 위치 링크는 메인으로, 페이지 구간은 등록한 경로로만 연결한다', async () => {
        const { pageAnchors, homeAnchors, canvasTarget, bannerDestination } =
            await import('../shared/banner-links.mjs');
        assert.deepEqual(pageAnchors('/'), homeAnchors);
        assert.deepEqual(
            pageAnchors('/info').map((link) => link.to),
            ['/info#qna'],
        );
        assert.deepEqual(pageAnchors('/boards'), []);
        assert.equal(canvasTarget('#courses'), '/#courses');
        assert.equal(canvasTarget('/info#qna'), '/info#qna');
        assert.equal(bannerDestination('/info#qna', true), '/info#qna');
        assert.throws(() => bannerDestination('#qna'));
        assert.throws(() => bannerDestination('/info#unknown'));
    });
});

// 실제 Gutenberg 블록과 합성 본문을 사용한다. 운영 DB·계정·콘텐츠에는 접속하지 않는다.
describe('Gutenberg의 글·사진 저장과 기존 기능 보존', function () {
    let content, blocks, dom;
    const globals = new Map();
    const paragraph = '<!-- wp:paragraph --><p>기존 문단 &amp; 안내</p><!-- /wp:paragraph -->';
    const unknown = '<!-- wp:plugin/special {"id":23} /-->';

    it('프레임을 추가해도 기존 상자·링크를 보존하며 16개를 초과하면 묶음을 넣지 않는다', async () => {
        const { frames, placeFrame, textBox } =
            await import('../client/src/shared/canvas-editor/presets.mjs');
        const { validateCanvasBoxes } = await import('../shared/page-canvas.mjs');
        const first = {
            ...textBox('기존 글', 30, 30, 240, 72, 26),
            link: { to: '/courses', newTab: false },
        };
        const original = structuredClone(first);
        for (const name of Object.keys(frames)) {
            const added = placeFrame(name, [first]);
            const boxes = [first, ...added];
            assert.equal(added.length, frames[name].length);
            assert.deepEqual(validateCanvasBoxes(boxes), boxes);
            assert.deepEqual(first, original);
            assert.deepEqual(placeFrame(name, Array(16).fill(first)), []);
        }
    });

    it('이름·표시 대상만 바꾸면 측정 좌표는 저장하지 않고 직접 이동한 좌표만 유지한다', async () => {
        const { layoutForSave } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        const measured = [{ id: 'shortcuts', position: { x: 0, y: 10, width: 10000 } }];
        const next = [{ ...measured[0], label: '학습', audience: 'members' }];
        assert.deepEqual(layoutForSave(next, measured), [
            { id: 'shortcuts', label: '학습', audience: 'members' },
        ]);
        assert.equal(layoutForSave(next, null), next);
        const moved = structuredClone(next);
        moved[0].position.y += 60;
        assert.equal(layoutForSave(moved, measured), moved);
    });

    it('복원할 자리가 비었으면 유지하고 겹치면 맨 아래에 복원한다', async () => {
        const { restoreRegion } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        const position = { x: 0, y: 0, width: 10000 };
        const layout = [
            { id: 'banners', position, height: 360 },
            { id: 'intro', hidden: true, height: 0, position },
        ];
        const grid = {
            querySelector: () => ({ offsetHeight: 360 }),
            getBoundingClientRect: () => ({ height: 640 }),
        };
        const { window, getComputedStyle } = globalThis;
        try {
            globalThis.window = { matchMedia: () => ({ matches: false }) };
            globalThis.getComputedStyle = () => ({ paddingBottom: '0px' });
            const restored = restoreRegion(layout, 'intro', grid);
            assert.equal(restored[1].position.y, 676);
            assert.equal(restored[1].hidden, undefined);
            assert.equal(layout[1].hidden, true);
            layout[1].position = { ...position, y: 450 };
            assert.equal(restoreRegion(layout, 'intro', grid)[1].position.y, 450);
        } finally {
            globalThis.window = window;
            globalThis.getComputedStyle = getComputedStyle;
        }
    });

    it('저장 충돌 시 서로 다른 수정은 합치고 같은 항목은 선택 전까지 반영하지 않는다', async () => {
        const { compareSections, mergeSections } =
            await import('../client/src/shared/layout-editor/layout-document.mjs');
        const { homeConfig } = await import('../client/src/pages/home/home-config.mjs');
        const { defaultSections, validateSections } = await import('../shared/home-sections.mjs');
        const base = validateSections(defaultSections);
        const mine = structuredClone(base),
            latest = structuredClone(base);
        mine.shortcuts[0].label = '내 변경';
        latest.courses.title = '다른 사람의 강좌';
        let changes = compareSections(base, mine, latest, homeConfig.units);
        const merged = mergeSections(latest, mine, changes, {}, homeConfig.validate);
        assert.equal(merged.courses.title, latest.courses.title);
        assert.equal(merged.shortcuts[0].label, '내 변경');
        latest.shortcuts[0].label = '동시 변경';
        changes = compareSections(base, mine, latest, homeConfig.units);
        assert.equal(mergeSections(latest, mine, changes, {}, homeConfig.validate), null);
        assert.deepEqual(
            mergeSections(latest, mine, changes, { 바로가기: 'latest' }, homeConfig.validate),
            latest,
        );
        assert.deepEqual(
            mergeSections(latest, mine, changes, { 바로가기: 'mine' }, homeConfig.validate),
            merged,
        );
        assert.equal(latest.shortcuts[0].label, '동시 변경');
    });

    it('자유 배치 이동은 폭에 비례하고 영역 순서를 바꿔도 저장 좌표는 유지한다', async () => {
        const { dragFree, regionStyle } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        const { moveRegion } = await import('../client/src/shared/layout-editor/regions.mjs');
        const item = { id: 'boards', width: 5, height: 0, position: { x: 0, y: 200, width: 5000 } };
        const start = { item, pageWidth: 1000 };
        const moved = dragFree(start, 83, -65);
        assert.deepEqual(moved.position, { x: 830, y: 135, width: 5000 });
        assert.deepEqual(dragFree(start, 800, -300).position, { x: 5000, y: 0, width: 5000 });
        assert.deepEqual(item.position, { x: 0, y: 200, width: 5000 });
        const reordered = moveRegion([moved, { id: 'courses' }], 0, 1);
        assert.equal(reordered[1], moved);
        assert.equal(regionStyle(reordered[1], 1)['--layer'], 2);
        assert.equal(regionStyle(reordered[1], 1)['--left'], '8.3%');
    });

    it('새 영역은 확장 배치에서도 본문에 추가하고 하단 여백은 높이에서 뺀다', async () => {
        const { newPosition } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        const grid = document.createElement('div');
        grid.style.paddingBottom = '80px';
        grid.getBoundingClientRect = () => ({ height: 580 });
        document.body.append(grid);
        try {
            const expected = { x: 0, y: 536, width: 10000, zone: 'main' };
            for (const flags of [{}, { wide: true }]) {
                assert.deepEqual(newPosition([{ position: flags }], grid), {
                    ...expected,
                    ...flags,
                });
            }
        } finally {
            grid.remove();
        }
    });

    it('좁은 화면에서는 넓은 화면의 위→아래 순서로 영역을 쌓는다', async () => {
        const { visualOrder } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        // 운영 배치처럼 목록에서는 공지가 배너보다 앞이지만 화면에서는 배너가 위에 있다.
        const layout = [
            { id: 'shortcuts', position: { x: 1444, y: 533, width: 7135 } },
            { id: 'boards', position: { x: 5078, y: 728, width: 3478 } },
            { id: 'banners', position: { x: 1444, y: 4, width: 7136 } },
            { id: 'side', position: { x: 0, y: 4, width: 1318 } },
        ];
        const order = visualOrder(layout);
        // 높이가 같은 배너와 side는 원래 목록 순서를 따른다.
        assert.deepEqual(
            order.map(({ item }) => item.id),
            ['banners', 'side', 'shortcuts', 'boards'],
        );
        // index는 원래 목록의 번호를 유지한다(편집·겹침 순서용).
        assert.deepEqual(
            order.map(({ index }) => index),
            [2, 3, 0, 1],
        );
        // 자동 정렬 배치는 목록 순서를 그대로 쓴다.
        const auto = [{ id: 'boards' }, { id: 'banners' }];
        assert.deepEqual(
            visualOrder(auto).map(({ item }) => item.id),
            ['boards', 'banners'],
        );
    });

    it('자유 영역 크기를 바꿀 때 왼쪽 위는 고정하고 오른쪽 경계를 지킨다', async () => {
        const { dragFree } = await import('../client/src/shared/layout-editor/free-position.mjs');
        const item = {
            id: 'boards',
            width: 5,
            height: 0,
            position: { x: 1200, y: 75, width: 5000 },
        };
        const start = { item, pageWidth: 1000, height: 150, resize: true };
        const grown = dragFree(start, 820, 80);
        assert.deepEqual(grown.position, { x: 1200, y: 75, width: 8800 });
        assert.equal(grown.height, 230);
        const narrow = dragFree(start, -990, 0);
        assert.equal(narrow.position.width, 2500);
        assert.equal(narrow.height, 0);
    });

    it('글 상자와 메인 영역은 중심과 양 끝에 맞추고 Alt로 맞춤을 해제한다', async () => {
        const { alignRegion } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        const item = { position: { x: 1000, y: 100, width: 3000 } };
        const start = { item, pageWidth: 1000, height: 100, targets: { x: [500], y: [200] } };
        const aligned = alignRegion(start, 249, 51, false);
        assert.deepEqual(aligned.item.position, { x: 3500, y: 150, width: 3000 });
        assert.deepEqual([aligned.x, aligned.y], [500, 200]);
        assert.deepEqual(alignRegion(start, 249, 51, true).item.position, {
            x: 3490,
            y: 151,
            width: 3000,
        });
    });

    it('편집 단축키는 글 입력 중인 사용자의 텍스트 변경과 복사를 가로채지 않는다', async () => {
        const { editorCommand } = await import('../client/src/shared/editor-keys.mjs');
        const press = (key, extra = {}) => editorCommand({ key, ctrlKey: true, ...extra });
        assert.equal(press('z'), 'undo');
        assert.equal(press('Z', { shiftKey: true }), 'redo');
        assert.equal(press('c'), 'copy');
        assert.equal(press('v'), 'paste');
        assert.equal(press('s'), 'save');
        assert.equal(press('Delete', { ctrlKey: false }), 'delete');
        for (const key of ['c', 'v', 'z', 'x']) {
            assert.equal(press(key, { target: { isContentEditable: true } }), null);
            assert.equal(press(key, { isComposing: true }), null);
        }
    });

    it('편집 메뉴를 열어도 단축키를 유지하고 다른 메뉴와 대화상자는 건드리지 않는다', async () => {
        const { editorCommand } = await import('../client/src/shared/editor-keys.mjs');
        const menu = document.createElement('div');
        menu.setAttribute('role', 'menu');
        const target = menu.appendChild(document.createElement('button'));
        const copy = () => editorCommand({ key: 'c', ctrlKey: true, target });
        assert.equal(copy(), null);
        menu.setAttribute('data-editor-shortcuts', '');
        assert.equal(copy(), 'copy');
        document.createElement('dialog').appendChild(menu);
        assert.equal(copy(), null);
    });

    it('한글 자판 단축키도 글자 조합 중이거나 입력칸에 있으면 내버려 둔다', async () => {
        const { editorCommand } = await import('../client/src/shared/editor-keys.mjs');
        const hangul = { key: 'ㅊ', code: 'KeyC', ctrlKey: true };
        assert.equal(editorCommand(hangul), 'copy');
        assert.equal(editorCommand({ ...hangul, key: 'ㅍ', code: 'KeyV' }), 'paste');
        assert.equal(editorCommand({ ...hangul, key: 'ㅋ', code: 'KeyZ', shiftKey: true }), 'redo');
        assert.equal(editorCommand({ ...hangul, isComposing: true }), null);
        assert.equal(
            editorCommand({ ...hangul, target: document.createElement('textarea') }),
            null,
        );
    });

    it('네 변은 한 축, 꼭짓점은 두 축을 조절하고 반대편 좌표를 유지한다', async () => {
        const { dragFree } = await import('../client/src/shared/layout-editor/free-position.mjs');
        const item = {
            id: 'courses',
            width: 6,
            height: 200,
            position: { x: 2000, y: 150, width: 4000 },
        };
        const start = { item, pageWidth: 1000, height: 200, resize: true };
        for (const edge of ['e', 'w', 's', 'n', 'ne', 'nw', 'se', 'sw']) {
            const result = dragFree({ ...start, edge }, 20, 10);
            const west = edge.includes('w'),
                north = edge.includes('n');
            const width = west ? 3800 : edge.includes('e') ? 4200 : 4000;
            const height = north ? 190 : edge.includes('s') ? 210 : 200;
            assert.deepEqual(
                result.position,
                { x: west ? 2200 : 2000, y: north ? 160 : 150, width },
                edge,
            );
            assert.equal(result.height, height, edge);
        }
    });

    it('전체 폭을 가로로 끌면 본문 안에 맞추고 비율 고정 중에는 반대 꼭짓점을 지킨다', async () => {
        const { dragFree } = await import('../client/src/shared/layout-editor/free-position.mjs');
        const full = {
            id: 'banners',
            width: 12,
            height: 0,
            position: { x: 0, y: 100, width: 10000 },
        };
        assert.deepEqual(dragFree({ item: full, pageWidth: 1000 }, 80, 17).position, {
            x: 800,
            y: 117,
            width: 9200,
        });
        const item = { ...full, ratio: [2, 1], position: { x: 2500, y: 100, width: 4000 } };
        const start = { item, pageWidth: 1000, height: 200, resize: true, edge: 'nw' };
        assert.deepEqual(dragFree(start, -30, -20).position, { x: 2100, y: 80, width: 4400 });
        assert.deepEqual(dragFree(start, 10, -500).position, { x: 500, y: 0, width: 6000 });
        assert.deepEqual(item.position, { x: 2500, y: 100, width: 4000 });
    });

    it('기본 영역은 숨기고 사본은 삭제하며 자유 영역의 상자는 따로 편집한다', async () => {
        const { copyRegion } = await import('../client/src/pages/home/home-config.mjs');
        const { removeRegion, layerTargets } =
            await import('../client/src/shared/layout-editor/regions.mjs');
        const { defaultLayout } = await import('../shared/home-sections.mjs');
        const first = copyRegion(defaultLayout[1], 'custom-1');
        assert.equal(copyRegion(first, 'custom-2').source, 'shortcuts');
        const hidden = removeRegion(defaultLayout, defaultLayout[1]);
        assert.equal(hidden[1].hidden, true);
        assert.equal(layerTargets(hidden, 0)[2][1], 2);
        assert.equal(defaultLayout[1].hidden, undefined);
        const custom = { id: 'custom-3', boxes: [{ text: '처음' }] };
        copyRegion(custom, 'custom-4').boxes[0].text = '고친 글';
        assert.equal(custom.boxes[0].text, '처음');
        assert.deepEqual(removeRegion([...hidden, first], first), hidden);
    });

    it('메인 배치 이동·크기 조절은 원본을 바꾸지 않고 남은 번호만 사용한다', async () => {
        const { homeConfig } = await import('../client/src/pages/home/home-config.mjs');
        const { layoutRequest } =
            await import('../client/src/shared/layout-editor/layout-document.mjs');
        const { moveRegion, regionSize, nextRegionId } =
            await import('../client/src/shared/layout-editor/regions.mjs');
        const { defaultLayout, defaultSections, maxCustomSections } =
            await import('../shared/home-sections.mjs');
        const moved = moveRegion(defaultLayout, 1, 0);
        assert.equal(defaultLayout[0].id, 'banners');
        assert.equal(moved[0].id, 'shortcuts');
        assert.deepEqual(moveRegion(moved, 0, 1), defaultLayout);
        assert.deepEqual(regionSize(1, -10), { width: 4, height: 0 });
        assert.deepEqual(regionSize(22, 2000), { width: 12, height: 1200 });
        const request = layoutRequest(homeConfig, { ...defaultSections, layout: moved }, 6);
        assert.deepEqual(JSON.parse(request.content).layout, moved);
        assert.equal(request.revision, 6);
        const full = Array.from({ length: maxCustomSections }, (_, i) => ({
            id: 'custom-' + (i + 1),
        }));
        assert.equal(nextRegionId(full), null);
        full.splice(1, 1);
        assert.equal(nextRegionId(full), 'custom-2');
    });

    it('이전 서버의 내부 포트가 달라도 사진 주소를 같은 공개 경로로 연다', async () => {
        const { normalizeLegacyImageUrls } = await import('../shared/page-images.mjs');
        assert.equal(
            normalizeLegacyImageUrls(
                '<img src="http://127.0.0.1:4001/wp-content/uploads/a.jpg"><img src="https://localhost:5444/wp-content/uploads/b.jpg">',
            ),
            '<img src="/wp-content/uploads/a.jpg"><img src="/wp-content/uploads/b.jpg">',
        );
        assert.equal(
            normalizeLegacyImageUrls('https://images.example.test/wp-content/uploads/a.jpg'),
            'https://images.example.test/wp-content/uploads/a.jpg',
        );
    });

    before(async function () {
        // 기본 블록 패키지의 최초 로드도 검사한다. 느린 PC의 준비 시간은 개별 검사와 분리한다.
        this.timeout(60000);
        const { JSDOM } = await import('jsdom');
        dom = new JSDOM('<!doctype html><html><body></body></html>', {
            url: 'https://mathsite.test/',
        });
        const values = {
            window: dom.window,
            document: dom.window.document,
            navigator: dom.window.navigator,
            getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
            requestAnimationFrame: (callback) => setTimeout(callback, 0),
            cancelAnimationFrame: clearTimeout,
        };
        for (const name of [
            'HTMLElement',
            'Element',
            'Node',
            'MutationObserver',
            'DOMParser',
            'File',
            'Blob',
        ])
            values[name] = dom.window[name];
        for (const [name, value] of Object.entries(values)) {
            globals.set(name, Object.getOwnPropertyDescriptor(global, name));
            Object.defineProperty(global, name, {
                value,
                configurable: true,
                writable: true,
            });
        }
        dom.window.matchMedia = () => ({
            matches: false,
            addListener() {},
            removeListener() {},
            addEventListener() {},
            removeEventListener() {},
        });
        require('@wordpress/block-library').registerCoreBlocks();
        blocks = require('@wordpress/blocks');
        // 브라우저용 ESM의 JSON import 대신 같은 패키지의 Node용 공식 CJS 진입점을 사용한다.
        const contentUrl = new URL(
            '../client/src/shared/page-editor/content.mjs',
            pathToFileURL(__filename),
        ).href;
        const blocksUrl = pathToFileURL(require.resolve('@wordpress/blocks')).href;
        register(
            'data:text/javascript,' +
                encodeURIComponent(`
      export function resolve(specifier, context, nextResolve) {
        if (context.parentURL === ${JSON.stringify(contentUrl)} && specifier === '@wordpress/blocks')
          return { url: ${JSON.stringify(blocksUrl)}, shortCircuit: true };
        return nextResolve(specifier, context);
      }
    `),
            pathToFileURL(__filename).href,
        );
        content = await import('../client/src/shared/page-editor/content.mjs');
        blocks.registerBlockType('mathsite/canvas', content.canvasSettings);
    });
    after(function () {
        dom?.window.close();
        for (const [name, descriptor] of globals) {
            if (descriptor) Object.defineProperty(global, name, descriptor);
            else delete global[name];
        }
    });

    function parsed(raw) {
        const template = document.createElement('template');
        template.innerHTML = raw;
        return template.content;
    }
    function make(name, attributes, innerBlocks) {
        return blocks.createBlock(name, attributes, innerBlocks);
    }
    function change(block, attributes) {
        return { ...block, attributes: { ...block.attributes, ...attributes } };
    }
    function native(...items) {
        return blocks.serialize(items);
    }
    function image(id, suffix) {
        return make('core/image', {
            id,
            url: `/wp-content/uploads/${suffix}.jpg`,
            alt: `${suffix} 대체 설명`,
            caption: `${suffix} 사진 설명`,
            sizeSlug: 'large',
        });
    }
    function buttons() {
        return make('core/buttons', {}, [
            make('core/button', { text: '기존 강좌 보기', url: '/courses' }),
        ]);
    }

    it('페이지별 기본 틀 3종은 독립적이고 기존 문단을 보존한 채 다시 열린다', async () => {
        const { pageBoxes, layouts } =
            await import('../client/src/shared/canvas-editor/presets.mjs');
        const original = content.createContent(paragraph);
        for (const slug of ['home', 'info', 'teacher', 'courses', 'boards', 'login', 'register']) {
            for (const kind of Object.keys(layouts)) {
                const boxes = pageBoxes(slug, kind);
                assert.equal(boxes.filter((box) => box.kind === 'image').length, 1);
                assert.ok(boxes.some((box) => box.kind === 'text'));
                const block = make('mathsite/canvas', { boxes });
                const raw = original.serialize([...original.blocks, block]);
                assert.ok(raw.startsWith(paragraph));
                const reopened = content.createContent(raw);
                assert.deepEqual(reopened.blocks[1].attributes.boxes, boxes);
                assert.equal(reopened.serialize(reopened.blocks), raw);
                assert.equal(
                    parsed(content.previewHtml(raw)).querySelectorAll('[data-mathsite-canvas]')
                        .length,
                    1,
                );
                boxes[1].text = '수정';
                assert.notEqual(pageBoxes(slug, kind)[1].text, boxes[1].text);
            }
        }
    });

    it('자유 배치 영역을 여러 개 넣고 다시 열어도 다른 본문과 사진을 그대로 유지한다', () => {
        const photo = {
            kind: 'image',
            image: '/wp-content/uploads/notice.jpg',
            alt: '겨울 수업 & 방학 -- 시간표',
            x: 30,
            y: 30,
            width: 180,
            height: 100,
            link: { to: '/courses', newTab: true },
        };
        const area = make('mathsite/canvas', { boxes: [photo] });
        const source = paragraph + native(area) + native(image(71, 'summer')) + native(area);
        const page = content.createContent(source);
        assert.equal(page.protectedIds.size, 0);
        assert.equal(page.serialize(page.blocks), source);
        const [intro, first, picture, last] = page.blocks;
        const updated = change(last, { boxes: [{ ...photo, x: 360, rotation: 10 }] });
        const saved = page.serialize([intro, first, picture, updated]);
        assert.ok(saved.includes(paragraph));
        assert.ok(saved.includes(native(image(71, 'summer'))));
        const preview = parsed(content.previewHtml(saved)).querySelectorAll(
            '[data-mathsite-canvas]',
        );
        assert.equal(preview.length, 2);
        const [a, b] = [...preview].map(
            (node) => JSON.parse(decodeURIComponent(node.dataset.mathsiteCanvas))[0],
        );
        assert.deepEqual(a, photo);
        assert.equal(b.x, 360);
        assert.equal(b.rotation, 10);
        assert.deepEqual(content.createContent(saved).blocks[3].attributes.boxes, [b]);
    });
    it('사진을 교체해도 링크·위치·회전·표시 방식을 미리보기와 저장본에 유지한다', async () => {
        const { updateBox } = await import('../client/src/shared/canvas-editor/geometry.mjs');
        const { imageFit, validateBoxList } = await import('../shared/banner-layout.mjs');
        const original = {
            kind: 'image',
            image: 'textbooks',
            alt: '기본 사진',
            x: 80,
            y: 80,
            width: 220,
            height: 130,
            rotation: 10,
            link: { to: '/courses', newTab: false },
        };
        const photo = { image: '/wp-content/uploads/class.jpg', alt: '수업 사진' };
        assert.equal(imageFit(original), 'cover');
        assert.equal(imageFit(photo), 'contain');
        for (const fit of ['contain', 'cover']) {
            const box = updateBox({ ...original, fit }, photo);
            assert.deepEqual(box, { ...original, fit, ...photo });
            const raw = native(make('mathsite/canvas', { boxes: [box] }));
            const preview = parsed(content.previewHtml(raw)).querySelector(
                '[data-mathsite-canvas]',
            );
            assert.deepEqual(JSON.parse(decodeURIComponent(preview.dataset.mathsiteCanvas)), [box]);
            assert.deepEqual(content.createContent(raw).blocks[0].attributes.boxes, [box]);
        }
        for (const fit of ['stretch', '', null, false])
            assert.throws(() => validateBoxList([{ ...original, fit }]), /사진 표시 방식/);
    });

    it('잘못된 자유 배치 영역은 저장하지 않고 기존 버튼과 본문을 유지한다', () => {
        const source = paragraph + native(buttons());
        const page = content.createContent(source);
        for (const boxes of [[], [{ kind: 'button' }], [{ kind: 'image', image: '/bad.png' }]]) {
            const invalid = make('mathsite/canvas', { boxes });
            assert.throws(() => page.serialize([...page.blocks, invalid]));
        }
        assert.equal(page.serialize(page.blocks), source);
    });

    it('사진 보관함은 JPG와 JPEG를 허용하고 크기 초과·미지원 파일은 전송 전에 거절한다', async () => {
        const { imageUploadSettings, uploadPageMedia } =
            await import('../client/src/shared/page-media.js');
        const { allowedMimeTypes, maxUploadFileSize } = imageUploadSettings;
        assert.equal(allowedMimeTypes.jpg, 'image/jpeg');
        assert.equal(allowedMimeTypes.jpeg, 'image/jpeg');
        assert.equal(maxUploadFileSize, 10 * 1024 * 1024);
        await assert.rejects(
            uploadPageMedia({ type: 'image/png', size: maxUploadFileSize + 1 }),
            /10MB/,
        );
        await assert.rejects(uploadPageMedia({ type: 'image/svg+xml', size: 5 }), /JPG/);
    });

    it('구텐베르크 기본 사진 블록은 Express 보관함에서 선택한 사진 크기를 조회한다', async function () {
        const { gutenbergMediaRequest } = await import('../client/src/shared/page-editor/media.js');
        const { listPageImages } = await import('../client/src/shared/page-media.js');
        const originalFetch = global.fetch;
        const requests = [];
        const image = {
            id: 9,
            url: '/api/pages/media/example.png',
            alt: '교실',
            caption: '학원 안내',
            title: '학원',
            mime: 'image/png',
            width: 500,
            height: 250,
            sizes: {
                thumbnail: { url: '/wp-content/uploads/legacy-thumb.png', width: 120, height: 60 },
            },
        };
        global.fetch = async (path, options) => {
            requests.push([path, options.method, options.credentials]);
            return Response.json({ images: [image], hasNext: false });
        };
        try {
            const types = await gutenbergMediaRequest({ path: '/wp/v2/types?context=view' });
            assert.equal(types.attachment.rest_base, 'media');
            const response = await gutenbergMediaRequest({
                path: '/wp/v2/media/9?context=view',
                parse: false,
            });
            const photo = await response.json();
            assert.equal(photo.source_url, image.url);
            assert.equal(photo.media_details.sizes.thumbnail.source_url, image.sizes.thumbnail.url);
            assert.equal((await listPageImages(3)).hasNext, false);
            assert.deepEqual(requests, [
                ['/api/pages/media?id=9', 'GET', 'same-origin'],
                ['/api/pages/media?page=3', 'GET', 'same-origin'],
            ]);
        } finally {
            global.fetch = originalFetch;
        }
    });

    it('기존 블록 원문을 보존하면서 미리보기의 비지원 요소는 표시하지 않는다', function () {
        const raw =
            '<!-- wp:html --><p>남길 안내</p><form><input value="이전 폼"></form><!-- /wp:html -->';
        const original = content.createContent(raw);
        assert.equal(original.serialize(original.blocks), raw);
        const preview = parsed(content.previewHtml(raw));
        assert.equal(preview.querySelector('p').textContent, '남길 안내');
        assert.equal(preview.querySelector('input,form'), null);
    });

    it('무변경 저장은 공백·엔티티·속성 따옴표까지 원문 그대로 유지', function () {
        const raw =
            '\n<!-- wp:paragraph {"align":"center"} -->\n<p class=has-text-align-center>수학 &#38; 영어</p>\n<!-- /wp:paragraph -->\n\t';
        const document = content.createContent(raw);
        assert.equal(document.serialize(document.blocks), raw);
    });
    it('빈 본문과 공백만 있는 본문도 불러오기만 하면 변경하지 않음', function () {
        for (const raw of ['', '\n\t ']) {
            const document = content.createContent(raw);
            assert.equal(document.serialize(document.blocks), raw);
        }
    });
    it('글을 수정한 뒤 실행 취소하면 원문 바이트로 돌아감', function () {
        const raw = '\n' + paragraph + '\n\n';
        const document = content.createContent(raw);
        const original = document.blocks[0];
        const edited = change(original, { content: '수정한 문단' });
        assert.match(document.serialize([edited]), /수정한 문단/);
        assert.equal(document.serialize([original]), raw);
    });
    it('문단의 굵게·기울임·링크 서식을 실제 Gutenberg HTML로 저장', function () {
        const document = content.createContent(paragraph);
        const value = '<strong>강조</strong> <em>설명</em> <a href="/courses">강좌 안내</a>';
        const saved = parsed(document.serialize([change(document.blocks[0], { content: value })]));
        assert.equal(saved.querySelector('strong').textContent, '강조');
        assert.equal(saved.querySelector('em').textContent, '설명');
        assert.equal(saved.querySelector('a').getAttribute('href'), '/courses');
    });
    it('글자 크기·색상·정렬을 저장한 뒤에도 다시 읽을 수 있음', function () {
        const document = content.createContent(paragraph);
        const edited = change(document.blocks[0], {
            style: {
                typography: { fontSize: '22px', lineHeight: '1.8', textAlign: 'center' },
                color: { text: '#89121c' },
            },
        });
        const saved = document.serialize([edited]);
        const element = parsed(saved).querySelector('p');
        assert(element.classList.contains('has-text-align-center'));
        assert.equal(element.style.fontSize, '22px');
        assert.equal(element.style.lineHeight, '1.8');
        assert.equal(element.style.color, 'rgb(137, 18, 28)');
        const reopened = content.createContent(saved);
        assert.equal(reopened.serialize(reopened.blocks), saved);
    });
    it('제목 단계 변경과 글 수정을 함께 저장', function () {
        const document = content.createContent(
            native(make('core/heading', { level: 3, content: '기존 제목' })),
        );
        const saved = parsed(
            document.serialize([change(document.blocks[0], { level: 2, content: '새 제목' })]),
        );
        assert.equal(saved.querySelector('h2').textContent, '새 제목');
        assert.equal(saved.querySelector('h3'), null);
    });
    it('기존 글을 유지하면서 새 문단과 사진을 추가할 수 있음', function () {
        const document = content.createContent(paragraph);
        const saved = document.serialize([
            ...document.blocks,
            make('core/paragraph', { content: '새 안내 문단' }),
            image(55, 'new'),
        ]);
        assert(saved.startsWith(paragraph));
        assert.equal(parsed(saved).querySelectorAll('p').length, 2);
        assert.equal(
            parsed(saved).querySelector('img').getAttribute('src'),
            '/wp-content/uploads/new.jpg',
        );
    });
    it('사진 교체·크기·대체 텍스트·캡션을 함께 저장', function () {
        const document = content.createContent(native(image(12, 'old')));
        const edited = change(document.blocks[0], {
            id: 55,
            url: '/wp-content/uploads/new.jpg',
            alt: '새 대체 설명',
            caption: '새 사진 설명',
            width: '320px',
            height: '180px',
        });
        const saved = document.serialize([edited]);
        const result = parsed(saved);
        const picture = result.querySelector('img');
        assert.equal(picture.getAttribute('src'), '/wp-content/uploads/new.jpg');
        assert.equal(picture.getAttribute('alt'), '새 대체 설명');
        assert.equal(picture.style.width, '320px');
        assert.equal(picture.style.height, '180px');
        assert(picture.classList.contains('wp-image-55'));
        assert.equal(result.querySelector('figcaption').textContent, '새 사진 설명');
        assert.doesNotMatch(saved, /wp-image-12|old\.jpg/);
    });
    it('한 사진만 교체해도 이웃한 사진의 원문·첨부 정보는 보존', function () {
        const first = native(image(12, 'first'));
        const second = native(image(23, 'second'));
        const document = content.createContent(first + '\n\n' + second);
        const saved = document.serialize([
            document.blocks[0],
            change(document.blocks[1], {
                id: 44,
                url: '/wp-content/uploads/replaced.jpg',
            }),
        ]);
        assert(saved.startsWith(first));
        const pictures = parsed(saved).querySelectorAll('img');
        assert.equal(pictures[0].getAttribute('src'), '/wp-content/uploads/first.jpg');
        assert(pictures[0].classList.contains('wp-image-12'));
        assert.equal(pictures[1].getAttribute('src'), '/wp-content/uploads/replaced.jpg');
    });
    it('2열 안의 한 문단을 수정해도 열 순서와 다른 열의 사진을 유지', function () {
        const raw = native(
            make('core/columns', {}, [
                make('core/column', {}, [make('core/paragraph', { content: '첫째 열' })]),
                make('core/column', {}, [image(12, 'second-column')]),
            ]),
        );
        const document = content.createContent(raw);
        const columns = document.blocks[0];
        const first = columns.innerBlocks[0];
        const next = {
            ...columns,
            innerBlocks: [
                {
                    ...first,
                    innerBlocks: [change(first.innerBlocks[0], { content: '첫째 열만 수정' })],
                },
                columns.innerBlocks[1],
            ],
        };
        const result = parsed(document.serialize([next]));
        const elements = result.querySelectorAll('.wp-block-column');
        assert.equal(elements.length, 2);
        assert.equal(elements[0].querySelector('p').textContent, '첫째 열만 수정');
        assert.equal(
            elements[1].querySelector('img').getAttribute('src'),
            '/wp-content/uploads/second-column.jpg',
        );
    });
    it('화면용 내부 이미지 주소 변환 때문에 원문을 자동 변경하지 않음', function () {
        const picture = image(12, 'internal');
        picture.attributes.url = 'http://127.0.0.1:4001/wp-content/uploads/internal.jpg';
        const rawImage = native(picture);
        const raw = paragraph + '\n\n' + rawImage;
        const document = content.createContent(raw);
        assert.equal(document.blocks[1].attributes.url, '/wp-content/uploads/internal.jpg');
        assert.equal(document.serialize(document.blocks), raw);
        const saved = document.serialize([
            change(document.blocks[0], { content: '글만 수정' }),
            document.blocks[1],
        ]);
        assert(saved.endsWith(rawImage));
        const resized = document.serialize([
            document.blocks[0],
            change(document.blocks[1], { width: '320px' }),
        ]);
        assert.equal(
            parsed(resized).querySelector('img').getAttribute('src'),
            '/wp-content/uploads/internal.jpg',
        );
        assert.equal(parsed(resized).querySelector('img').style.width, '320px');
    });
    it('미지원 블록과 오래된 HTML을 이웃 글 수정 후에도 원문 그대로 보존', function () {
        for (const protectedRaw of [unknown, '<div class="legacy">이전 HTML &#38; 안내</div>']) {
            const document = content.createContent(paragraph + '\n\n' + protectedRaw);
            assert(document.protectedIds.size > 0);
            const saved = document.serialize([
                change(document.blocks[0], { content: '수정' }),
                ...document.blocks.slice(1),
            ]);
            assert(saved.endsWith(protectedRaw));
        }
    });
    it('보호된 블록 수정·삭제·복제는 저장 단계에서도 거절', function () {
        const document = content.createContent(paragraph + '\n\n' + unknown);
        const protectedBlock = document.blocks.find((block) =>
            document.protectedIds.has(block.clientId),
        );
        assert(protectedBlock);
        assert.throws(() =>
            document.serialize(document.blocks.filter((block) => block !== protectedBlock)),
        );
        assert.throws(() =>
            document.serialize(
                document.blocks.map((block) =>
                    block === protectedBlock ? change(block, { content: '임의 변경' }) : block,
                ),
            ),
        );
        assert.throws(() =>
            document.serialize([...document.blocks, blocks.cloneBlock(protectedBlock)]),
        );
    });
    it('기존 버튼은 원문과 목적지를 유지하고 주변 글은 편집 가능', function () {
        const originalButtons = native(buttons());
        const document = content.createContent(paragraph + '\n\n' + originalButtons);
        const saved = document.serialize([
            change(document.blocks[0], { content: '새 안내' }),
            document.blocks[1],
        ]);
        assert(saved.endsWith(originalButtons));
        assert.equal(
            parsed(saved).querySelector('.wp-block-button__link').getAttribute('href'),
            '/courses',
        );
    });
    it('기존 버튼의 문구·서식은 편집해도 원래 목적지를 유지', function () {
        const document = content.createContent(native(buttons()));
        const group = document.blocks[0];
        const next = {
            ...group,
            innerBlocks: [
                change(group.innerBlocks[0], {
                    text: '수학 강좌 보기',
                    style: { color: { text: '#ffffff', background: '#89121c' } },
                }),
            ],
        };
        const result = parsed(document.serialize([next])).querySelector('.wp-block-button__link');
        assert.equal(result.textContent, '수학 강좌 보기');
        assert.equal(result.getAttribute('href'), '/courses');
        assert.equal(result.style.backgroundColor, 'rgb(137, 18, 28)');
    });
    it('기존 버튼의 목적지 변경과 삭제를 거절', function () {
        const document = content.createContent(native(buttons()));
        const group = document.blocks[0];
        const next = {
            ...group,
            innerBlocks: [
                change(group.innerBlocks[0], {
                    url: '/auth/register',
                    text: '새 기능',
                }),
            ],
        };
        assert.throws(() => document.serialize([next]));
        assert.throws(() => document.serialize([]));
    });
    it('새 버튼은 최상위와 중첩 구역 모두에서 추가 불가', function () {
        const document = content.createContent(paragraph);
        for (const newBlock of [buttons(), make('core/group', {}, [buttons()])])
            assert.throws(() => document.serialize([...document.blocks, newBlock]));
        assert(!content.CONTENT_BLOCKS.includes('core/button'));
        assert(!content.CONTENT_BLOCKS.includes('core/buttons'));
    });
    it('기존 버튼 복제나 같은 clientId 재사용으로 새 버튼을 만들 수 없음', function () {
        const document = content.createContent(native(buttons()));
        assert.throws(() =>
            document.serialize([...document.blocks, blocks.cloneBlock(document.blocks[0])]),
        );
        assert.throws(() => document.serialize([...document.blocks, document.blocks[0]]));
    });
    it('새 HTML·폼·동적 블록은 저장하지 않음', function () {
        const document = content.createContent(paragraph);
        const forbidden = [
            make('core/html', { content: '<form><button>신청</button></form>' }),
            make('core/shortcode', { text: '[external_form]' }),
            make('core/latest-posts'),
        ];
        for (const item of forbidden)
            assert.throws(() => document.serialize([...document.blocks, item]));
    });
    it('새 데이터 바인딩을 넣어 정적 글을 외부 기능으로 바꾸지 못함', function () {
        const document = content.createContent(paragraph);
        const next = change(document.blocks[0], {
            metadata: { bindings: { content: { source: 'plugin/dynamic' } } },
        });
        assert.throws(() => document.serialize([next]));
    });
    it('잘못된 블록 속성 JSON은 자동 복구하거나 삭제하지 않음', function () {
        for (const attributes of ['{"id":}', 'null', '[]', '"wrong"']) {
            const raw = `<!-- wp:image ${attributes} --><figure class="wp-block-image"><img src="/old.png" alt=""/></figure><!-- /wp:image -->`;
            const document = content.createContent(raw);
            assert.equal(document.serialize(document.blocks), raw);
            assert(document.protectedIds.size > 0);
        }
    });
    it('닫히지 않거나 잘못 중첩된 블록은 변환 전에 거절', function () {
        for (const raw of [
            '<!-- wp:paragraph --><p>내용</p>',
            '<!-- /wp:paragraph -->',
            '<!-- wp:group --><!-- wp:paragraph --><!-- /wp:group --><!-- /wp:paragraph -->',
        ])
            assert.throws(() => content.createContent(raw), /블록 구조/);
    });
    it('문단 속 HTML로 새 기능 버튼이나 스크립트를 추가할 수 없음', function () {
        const document = content.createContent(paragraph);
        for (const value of [
            '<button>새 기능</button>',
            '<a href="/register" role="button">새 기능</a>',
            '<script>alert(1)</script>',
        ])
            assert.throws(() =>
                document.serialize([change(document.blocks[0], { content: value })]),
            );
    });
    it('표시용 편집 속성이나 React 연결 정보가 저장 본문에 들어가지 않음', function () {
        const document = content.createContent(paragraph);
        const saved = document.serialize([
            change(document.blocks[0], { content: '<strong>수정</strong>' }),
        ]);
        assert.doesNotMatch(saved, /clientId|contenteditable|data-ms-|data-wp-|block-editor/);
    });
});

describe('공통 캔버스의 상자 자르기', function () {
    const photo = {
        kind: 'image',
        image: 'textbooks',
        alt: '교재',
        x: 40,
        y: 30,
        width: 1100,
        height: 361,
    };
    it('네 모서리를 바깥으로 끌면 반대편은 고정되고 같은 거리만큼 줄이면 복원된다', async () => {
        const { resizeBox, resizeHandle } =
            await import('../client/src/shared/canvas-editor/geometry.mjs');
        const { canvasWidth, canvasHeight, validateBoxList } =
            await import('../shared/banner-layout.mjs');
        for (const corner of ['nw', 'ne', 'sw', 'se']) {
            const dx = corner.includes('w') ? -160 : 160;
            const dy = corner.includes('n') ? -100 : 100;
            const [box] = resizeBox([photo], 0, dx, dy, corner);
            assert.deepEqual(box, {
                ...photo,
                x: Math.min(dx, 0) + 40,
                y: Math.min(dy, 0) + 30,
                width: 1260,
                height: 461,
            });
            assert.deepEqual(validateBoxList([box]), [box]);
            const handle = resizeHandle(box, corner, 0.5);
            const x = box.x + box.width / 2 + handle.dx;
            const y = box.y + box.height / 2 + handle.dy;
            assert.ok(x >= 14 && x <= canvasWidth - 14 && y >= 14 && y <= canvasHeight - 14);
            assert.deepEqual(resizeBox([box], 0, -dx, -dy, corner), [photo]);
        }
    });
    it('두 배까지 늘릴 수 있고 완전히 사라진 상자와 정수가 아닌 좌표는 거절한다', async () => {
        const { resizeBox, rotateBox } =
            await import('../client/src/shared/canvas-editor/geometry.mjs');
        const { maxWidth, maxHeight, validateBoxList } =
            await import('../shared/banner-layout.mjs');
        const [large] = resizeBox([photo], 0, 9000, 9000);
        assert.deepEqual(large, { ...photo, width: maxWidth, height: maxHeight });
        const turned = rotateBox(large, 45);
        assert.equal(turned.width, maxWidth);
        assert.deepEqual(validateBoxList([turned]), [turned]);
        for (const invalid of [
            { x: -photo.width },
            { y: 421 },
            { x: 0.2 },
            { width: maxWidth + 1 },
            { height: maxHeight + 1 },
            { x: -170, y: -80, width: 200, height: 16, rotation: -45 },
        ])
            assert.throws(() => validateBoxList([{ ...photo, ...invalid }]));
    });
    it('경계에서 회전한 사진과 글을 함께 이동해도 두 상자 사이의 간격을 유지한다', async () => {
        const { moveBoxes } = await import('../client/src/shared/canvas-editor/geometry.mjs');
        const { validateBoxList } = await import('../shared/banner-layout.mjs');
        const { textBox } = await import('../client/src/shared/canvas-editor/presets.mjs');
        const boxes = [{ ...photo, rotation: 35 }, textBox('인사말', 100, 150, 320, 64, 24)];
        const next = moveBoxes(boxes, [0, 1], -2000, 2400).boxes;
        assert.deepEqual(validateBoxList(next), next);
        assert.equal(next[1].x - next[0].x, 60);
        assert.equal(next[1].y - next[0].y, 120);
    });
});

describe('페이지 영역 크기 조절 정렬선', function () {
    const item = {
        id: 'boards',
        width: 6,
        height: 200,
        fixed: true,
        position: { x: 2000, y: 150, width: 4000 },
    };
    const start = { item, pageWidth: 1000, height: 200, resize: true };

    it('네 변과 네 모서리는 움직이는 축만 맞추고 Alt를 누르면 해제한다', async () => {
        const { alignRegion } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        for (const edge of ['n', 's', 'w', 'e', 'nw', 'se', 'sw', 'ne']) {
            const left = edge.includes('w'),
                top = edge.includes('n');
            const wide = /[ew]/.test(edge),
                tall = /[ns]/.test(edge);
            const targets = { x: [left ? 180 : 620], y: [top ? 130 : 370] };
            const resize = { ...start, edge, targets };
            // 19px 이동하면 1px 떨어진 형제 영역의 선까지 맞춘다.
            const dx = left ? -19 : 19,
                dy = top ? -19 : 19;
            const result = alignRegion(resize, dx, dy);
            assert.equal(result.x, wide ? targets.x[0] : undefined, edge);
            assert.equal(result.y, tall ? targets.y[0] : undefined, edge);
            assert.deepEqual(
                result.item.position,
                { x: left ? 1800 : 2000, y: top ? 130 : 150, width: wide ? 4200 : 4000 },
                edge,
            );
            assert.equal(result.item.height, tall ? 220 : 200, edge);
            const free = alignRegion(resize, dx, dy, true);
            assert.deepEqual([free.x, free.y], [undefined, undefined], edge);
            assert.equal(free.item.position.width, wide ? 4190 : 4000, edge);
            assert.equal(free.item.height, tall ? 219 : 200, edge);
        }
    });

    it('중심을 맞추고 고정 비율이나 최소 크기 때문에 닿지 않는 선은 숨긴다', async () => {
        const { alignRegion } =
            await import('../client/src/shared/layout-editor/free-position.mjs');
        const resize = { ...start, edge: 'se' };
        const center = alignRegion({ ...resize, targets: { x: [410], y: [260] } }, 19, 19);
        assert.deepEqual(
            [center.x, center.y, center.item.position.width, center.item.height],
            [410, 260, 4200, 220],
        );
        const locked = { ...item, fixed: false, height: 0, ratio: [2, 1] };
        const ratio = alignRegion(
            { ...resize, item: locked, targets: { x: [620], y: [390] } },
            19,
            39,
        );
        assert.deepEqual([ratio.x, ratio.y, ratio.item.position.width], [undefined, 390, 4800]);
        const min = alignRegion({ ...resize, targets: { x: [440], y: [183] } }, -159, -168);
        assert.deepEqual(
            [min.x, min.y, min.item.position.width, min.item.height],
            [undefined, undefined, 2500, 48],
        );
    });
});

describe('공통 영역 배치와 메인 전용 저장 규칙', function () {
    const icon = {
        kind: 'image',
        image: 'shortcut-school',
        alt: '학원 소개',
        x: 10,
        y: 20,
        width: 54,
        height: 54,
    };
    const canvas = { placement: 'replace', boxes: [icon] };

    it('모든 화면에서 글·사진을 네 방향에 배치하고 안내 영역만 교체한다', async () => {
        const { pageLayouts } = await import('../shared/page-layouts.mjs');
        const { validateLibrary } = await import('../shared/editor-library.mjs');
        const { canReplaceContent } = await import('../shared/region-layout.mjs');
        const { textBox } = await import('../client/src/shared/canvas-editor/presets.mjs');
        const boxes = [icon, textBox('안내 문구', 100, 20, 240, 72, 26)];
        for (const page of Object.values(pageLayouts)) {
            for (const placement of ['above', 'below', 'left', 'right']) {
                const layout = page.defaultLayout.map((item) => ({
                    ...item,
                    canvas: { placement, boxes },
                }));
                assert.deepEqual(page.validate({ layout }).layout, layout);
            }
            for (const item of page.defaultLayout) {
                const allowed = ['intro', 'qna', 'profile'].includes(item.id);
                assert.equal(canReplaceContent(item), allowed);
                const layout = page.defaultLayout.map((r) => (r === item ? { ...r, canvas } : r));
                const archive = { frames: [], layouts: [{ name: '안내', layout }] };
                if (allowed) {
                    assert.deepEqual(page.validate({ layout }).layout, layout);
                    assert.deepEqual(validateLibrary(archive, page.library.schema), archive);
                } else {
                    assert.throws(() => page.validate({ layout }), /교체/);
                    assert.throws(() => validateLibrary(archive, page.library.schema), /교체/);
                }
            }
        }
    });

    it('메인 사본의 상자와 링크를 독립적으로 보존하고 배너 교체·자유 영역 중첩은 막는다', async () => {
        const { defaultLayout, validateLayout } = await import('../shared/home-sections.mjs');
        const { canReplaceContent } = await import('../shared/region-layout.mjs');
        const icons = ['school', 'teacher', 'play', 'question', 'news'].map((name) => ({
            ...icon,
            image: 'shortcut-' + name,
            link: { to: '/courses', newTab: false },
        }));
        const copy = { id: 'custom-1', width: 12, height: 0 };
        for (const { id } of defaultLayout) {
            const source = { ...copy, source: id, canvas: { ...canvas, boxes: icons } };
            const layout = defaultLayout.map((r) => (r.id === id ? { ...r, canvas } : r));
            assert.equal(canReplaceContent(source), id !== 'banners');
            if (id === 'banners') {
                assert.throws(() => validateLayout(layout), /교체/);
                assert.throws(() => validateLayout([...defaultLayout, source]), /교체/);
            } else {
                assert.deepEqual(validateLayout([...layout, source]), [...layout, source]);
            }
        }
        assert.throws(() =>
            validateLayout([
                ...defaultLayout,
                { ...copy, boxes: icons, canvas: { ...canvas, placement: 'above' } },
            ]),
        );
        for (const invalid of [
            null,
            {},
            { ...canvas, html: '임의 내용' },
            { ...canvas, placement: 'inside' },
            { ...canvas, boxes: [] },
            { ...canvas, boxes: Array(17).fill(icon) },
            { ...canvas, boxes: [{ ...icon, image: 'shortcut-private' }] },
            { ...canvas, boxes: [{ ...icon, link: { to: '/manager', newTab: false } }] },
        ]) {
            assert.throws(() =>
                validateLayout([...defaultLayout, { ...copy, source: 'intro', canvas: invalid }]),
            );
        }
    });

    it('다른 페이지는 자체 필수 영역을 쓰고 좌표와 너비는 같은 기준으로 검사한다', async () => {
        const { validateRegionLayout } = await import('../shared/region-layout.mjs');
        const schema = { requiredIds: ['profile', 'history'] };
        const profile = { id: 'profile', width: 12, height: 120 };
        const history = { id: 'history', width: 6, height: 0 };
        const layout = [history, profile];
        assert.deepEqual(validateRegionLayout(layout, schema), layout);
        for (const invalid of [
            [profile],
            [history, profile, profile],
            [history, { ...profile, width: 13 }],
            [history, { ...profile, position: { x: 0, y: 0, width: 5000 } }],
            layout.map((item) => ({ ...item, position: { x: 8000, y: 0, width: 5000 } })),
        ])
            assert.throws(() => validateRegionLayout(invalid, schema));
    });

    it('홈과 보관함은 같은 기본 영역과 사본별 독립된 안내 페이지를 요구한다', async () => {
        const { defaultLayout, defaultSections, validateSections } =
            await import('../shared/home-sections.mjs');
        const { validateLibrary } = await import('../shared/editor-library.mjs');
        const home = (layout) => validateSections({ ...defaultSections, layout }).layout;
        const preset = (layout) =>
            validateLibrary({ layouts: [{ name: '기본', layout }], frames: [] }).layouts[0].layout;
        const copy = {
            id: 'custom-1',
            width: 12,
            height: 0,
            source: 'intro',
            data: { page: 'home-' + 'a'.repeat(32) },
        };
        const layout = [copy, ...defaultLayout];
        for (const save of [home, preset]) {
            assert.deepEqual(save(layout), layout);
            for (const area of defaultLayout)
                assert.throws(() => save(layout.filter((item) => item !== area)));
            const duplicate = { ...copy, id: 'custom-2' };
            assert.throws(() => save([...layout, duplicate]), /각자 다른 페이지/);
            // 배치 방식까지 섞여 있어도 종전처럼 사본 오류를 먼저 알린다.
            const position = { x: 0, y: 0, width: 5000 };
            assert.throws(() => save([...layout, { ...duplicate, position }]), /각자 다른 페이지/);
            assert.throws(() => save([...defaultLayout, { ...copy, source: 'profile' }]));
        }
    });
});

describe('메인 편집 구역의 좌표와 경계', function () {
    let zones, free;
    before(async () => {
        zones = await import('../client/src/shared/layout-editor/zones.mjs');
        free = await import('../client/src/shared/layout-editor/free-position.mjs');
    });
    const page = {
        width: 1000,
        origin: 100,
        span: 800,
        left: 100,
        right: 100,
        header: 120,
        body: 500,
        footer: 100,
    };
    const position = { x: 1000, y: 25, width: 4000 };

    it('구역이 없던 기존 영역은 기본 폭과 확장 폭에서 각각 저장 당시 격자를 쓴다', () => {
        const wide = { ...page, origin: 0, span: 1000 };
        for (const [grid, pos] of [
            [page, position],
            [wide, { ...position, wide: true }],
        ]) {
            const box = zones.zoneBox(grid, pos);
            assert.equal(box.width, grid.span);
            const start = { item: { position: pos }, box, pageWidth: box.width, height: 60 };
            assert.equal(free.dragFree(start, grid.span / 10, 0).position.x, 2000);
            assert.equal(free.regionStyle(start.item, 0, grid)['--left'], '10%');
        }
    });

    it('겹침을 켜면 같은 화면 위치를 전체 폭 좌표로 바꾸고 끄면 복원한다', () => {
        const item = { position: { ...position, zone: 'main' } };
        const next = { position: { ...item.position, overlap: true } };
        const open = zones.updatePlacement(item, next, page, 60);
        assert.deepEqual(open.position, { ...next.position, x: 1800, width: 3200 });
        assert.deepEqual(zones.updatePlacement(open, item, page, 60), item);
    });

    it('예전 확장 배치는 가로 좌표를 그대로 쓰고 헤더로 옮길 때만 겹침을 기록한다', async () => {
        const original = { position: { ...position, wide: true } };
        const box = zones.zoneBox(page, original.position);
        const moved = free.dragFree(
            { item: original, box, pageWidth: box.width, height: 60 },
            0,
            -80,
        );
        assert.deepEqual(moved.position, { ...original.position, y: -55, overlap: true });
        assert.equal(zones.zoneBox(page, moved.position).width, box.width);
        const { defaultLayout, validateLayout } = await import('../shared/home-sections.mjs');
        const saved = validateLayout(
            defaultLayout.map((r) => ({ ...r, position: moved.position })),
        );
        assert.deepEqual(saved[0].position, moved.position);
    });

    it('드래그와 모서리 조절은 각 구역을 지키고 겹침은 헤더 위부터 푸터 끝까지 허용한다', () => {
        // 좌표는 각 구역의 시작점을 기준으로 하고 겹침의 y만 본문 위로 올라간다.
        for (const [zone, left, top, width, minY, bottom] of [
            ['header', -100, -120, 1000, 0, 120],
            ['left', -100, 0, 100, 0, 500],
            ['main', 0, 0, 800, 0, 500],
            ['right', 800, 0, 100, 0, 500],
            ['footer', -100, 500, 1000, 0, 100],
            ['overlap', -100, 0, 1000, -120, 600],
        ]) {
            const mode = zone === 'overlap' ? { zone: 'main', overlap: true } : { zone };
            const item = { position: { ...position, ...mode } };
            const box = zones.zoneBox(page, item.position);
            assert.deepEqual(box, { left, top, width, minY, bottom }, zone);
            const start = { item, box, pageWidth: width, height: 60 };
            const move = free.dragFree(start, 2000, 2000).position;
            assert.deepEqual([move.x, move.y], [6000, bottom - 60], zone);
            const resize = { ...start, resize: true };
            const nw = free.dragFree({ ...resize, edge: 'nw' }, -2000, -2000);
            assert.deepEqual([nw.position.x, nw.position.y, nw.height], [0, minY, 85 - minY], zone);
            const se = free.dragFree({ ...resize, edge: 'se' }, 2000, 2000);
            assert.deepEqual([se.position.width, se.height], [9000, bottom - 25], zone);
        }
    });

    it('위치 잠금은 기준점을, 크기 잠금은 크기를 지키고 안내선은 따로 끈다', () => {
        const start = (flags) => ({
            item: { position: { ...position, ...flags } },
            pageWidth: 1000,
            height: 60,
        });
        const fixed = start({ lockMove: true });
        assert.equal(free.dragFree(fixed, 10, 10), fixed.item);
        assert.equal(free.dragFree({ ...fixed, resize: true, edge: 'nw' }, 10, 10), fixed.item);
        assert.equal(free.dragFree({ ...fixed, resize: true, edge: 'se' }, 10, 10).height, 70);
        const sized = start({ lockSize: true });
        assert.equal(free.dragFree({ ...sized, resize: true }, 10, 10), sized.item);
        assert.equal(free.dragFree(sized, 10, 10).position.x, 1100);
        const targets = { x: [120], y: [45] };
        for (const guides of [true, false]) {
            const result = free.alignRegion({ ...start({ guides }), targets }, 19, 19);
            assert.deepEqual([result.x, result.y], guides ? [120, 45] : [undefined, undefined]);
            assert.equal(result.item.position.x, guides ? 1200 : 1190);
        }
    });

    it('본문과 사이드를 같이 끌면 먼저 경계에 닿는 쪽까지 같은 픽셀만 이동한다', () => {
        const grid = { querySelector: () => ({ offsetHeight: 60 }) };
        const limits = zones.movementLimits(grid, page, [
            { id: 'courses', position: { ...position, zone: 'main' } },
            { id: 'boards', position: { ...position, zone: 'right', y: 420 } },
        ]);
        // 본문 폭 800px의 6.25%와 사이드 폭 100px의 50%는 모두 50px이다.
        assert.deepEqual(zones.commonShift(limits, 200, 90), {
            courses: { x: 625, y: 20 },
            boards: { x: 5000, y: 20 },
        });
    });

    it('모바일은 헤더, 본문과 사이드의 화면 순서, 푸터로 쌓고 원래 인덱스를 보존한다', () => {
        const layout = ['footer', 'left', 'main', 'header'].map((zone, y) => ({
            position: { ...position, zone, y },
        }));
        assert.deepEqual(
            free.visualOrder(layout).map(({ index }) => index),
            [3, 1, 2, 0],
        );
    });
});

describe('메인 영역 복제와 다중 선택 이동', function () {
    it('기존 배치를 불러와도 기본 영역의 그룹 제한과 자유 영역의 독립 설정을 유지한다', async () => {
        const { copyRegion } = await import('../client/src/pages/home/home-config.mjs');
        const { restoreLayout } = await import('../client/src/shared/layout-editor/regions.mjs');
        const { regionOptions } = await import('../shared/region-options.mjs');
        const banner = { id: 'banners', audience: 'groups', groupIds: [2] };
        const custom = { id: 'custom-1', boxes: [], audience: 'members', tag: 'aside' };
        const old = [{ id: 'banners' }, custom, { id: 'custom-2', source: 'banners' }];
        const restored = restoreLayout(old, [banner]);
        assert.deepEqual(restored[0], banner);
        assert.deepEqual(regionOptions(restored[1]), { audience: 'members', tag: 'aside' });
        assert.deepEqual(regionOptions(restored[2]), regionOptions(banner));
        const copy = copyRegion(restored[0], 'custom-3');
        copy.groupIds.push(3);
        assert.deepEqual(banner.groupIds, [2]);
        assert.equal(old[0].audience, undefined);
    });

    it('원본과 사본, 사본의 사본은 배너 글·사진·링크와 자동 넘김을 따로 저장한다', async () => {
        const { homeConfig, copyRegion } = await import('../client/src/pages/home/home-config.mjs');
        const { layoutRequest } =
            await import('../client/src/shared/layout-editor/layout-document.mjs');
        const { defaultLayout, defaultSections } = await import('../shared/home-sections.mjs');
        const { textBox } = await import('../client/src/shared/canvas-editor/presets.mjs');
        const sections = structuredClone(defaultSections);
        const banner = sections.banners[0];
        banner.boxes = [
            textBox('겨울 수업', 40, 40, 360, 60, 32),
            { ...textBox(banner.button, 40, 150, 240, 50, 20), kind: 'button' },
            {
                kind: 'image',
                image: '/wp-content/uploads/notice.jpg',
                alt: '수업',
                x: 600,
                y: 40,
                width: 400,
                height: 300,
                link: { to: '/courses', newTab: false },
            },
        ];
        const first = copyRegion(defaultLayout[0], 'custom-1', sections);
        banner.boxes[0].text = '봄 수업';
        first.data.autoPlay = false;
        first.data.banners[0].boxes[2].link.to = '/boards';
        const second = copyRegion(first, 'custom-2', sections);
        first.data.banners[0].boxes[2].image = '/wp-content/uploads/spring.jpg';
        second.data.banners[0].boxes[0].text = '여름 수업';
        const request = layoutRequest(
            homeConfig,
            { ...sections, layout: [...defaultLayout, first, second] },
            1,
        );
        const saved = JSON.parse(request.content);
        const copies = saved.layout.slice(-2).map((r) => r.data);
        const all = [saved, ...copies];
        const boxes = all.map((s) => s.banners[0].boxes);
        assert.deepEqual(
            boxes.map((b) => b[0].text),
            ['봄 수업', '겨울 수업', '여름 수업'],
        );
        assert.deepEqual(
            boxes.map((b) => b[2].link.to),
            ['/courses', '/boards', '/boards'],
        );
        assert.equal(boxes[2][2].image, '/wp-content/uploads/notice.jpg');
        assert.deepEqual(
            all.map((s) => s.autoPlay),
            [true, false, false],
        );
    });

    it('기존 공유형 바로가기·강좌·공지 사본도 원본 설정이 바뀌기 전에 분리한다', async () => {
        const { separateCopies, copyRegion } =
            await import('../client/src/pages/home/home-config.mjs');
        const { defaultSections } = await import('../shared/home-sections.mjs');
        const sections = structuredClone(defaultSections);
        const old = ['shortcuts', 'courses', 'boards'].map((source, i) => ({
            id: 'custom-' + (i + 1),
            source,
            width: 6,
            height: 0,
        }));
        const [links, courses, boards] = separateCopies(old, sections);
        sections.shortcuts[0].label = '원본 수정';
        assert.equal(links.data.shortcuts[0].label, defaultSections.shortcuts[0].label);
        const newLinks = copyRegion(links, 'custom-4', sections);
        newLinks.data.shortcuts[0].text = '새 사본 설명';
        assert.equal(links.data.shortcuts[0].text, defaultSections.shortcuts[0].text);
        for (const copy of [courses, boards]) {
            const key = copy.source;
            const second = copyRegion(copy, 'custom-5', sections);
            sections[key].title = '원본 제목';
            copy.data[key].limit = 1;
            assert.deepEqual(second.data[key], defaultSections[key]);
            assert.equal(copy.data[key].title, defaultSections[key].title);
            assert.equal(sections[key].limit, defaultSections[key].limit);
        }
        assert.ok(old.every((item) => !item.data));
    });

    it('여러 영역을 함께 움직일 때 어느 쪽이 먼저 경계에 닿아도 간격과 크기를 유지한다', async () => {
        const { groupShift, shifted } =
            await import('../client/src/shared/layout-editor/regions.mjs');
        const { maxRegionTop, regionScale } = await import('../shared/home-sections.mjs');
        const group = [
            { id: 'courses', position: { x: 1000, y: 180, width: 3000 } },
            { id: 'boards', position: { x: 5000, y: 40, width: 4000 } },
        ];
        const original = structuredClone(group);
        for (const [dx, dy, x, y] of [
            [50, -10, 50, -10],
            [-regionScale, -maxRegionTop, -1000, -40],
            [regionScale, maxRegionTop, 1000, maxRegionTop - 180],
        ]) {
            const offset = groupShift(group, dx, dy);
            assert.deepEqual(offset, { x, y });
            const [a, b] = group.map((item) => shifted(item, offset).position);
            assert.deepEqual([b.x - a.x, b.y - a.y, a.width, b.width], [4000, -140, 3000, 4000]);
        }
        assert.deepEqual(group, original);
    });
});

describe('영역 추가 템플릿', function () {
    it('참고한 시안마다 출처와 배치 설명이 있고 공개할 상자에는 출처를 넣지 않는다', async () => {
        const { templates } = await import('../client/src/shared/region-templates/catalog.mjs');
        const original = (await import('../client/src/shared/region-templates/original.mjs'))
            .default;
        const urls = new Set();
        for (const { name, reference, boxes } of templates.filter((t) => !original.includes(t))) {
            assert.ok(reference?.title.trim() && reference.note.trim(), name);
            const url = new URL(reference.url);
            assert.equal(url.protocol, 'https:', name);
            assert.ok(!url.username && !url.password, name);
            assert.ok(!urls.has(url.href), name);
            urls.add(url.href);
            assert.ok(!JSON.stringify(boxes).includes(reference.url), name);
        }
        assert.ok(urls.size > 0);
    });

    it('그림과 문구를 바꾸거나 상자를 조금 옮긴 배치를 중복 등록하지 않는다', async () => {
        const { templates } = await import('../client/src/shared/region-templates/catalog.mjs');
        // 색·문구·이미지 파일·회전·쌓임 순서를 제외하고 상자의 자리와 크기만 비교한다.
        function signature(boxes, unit) {
            return boxes
                .map(({ x, y, width, height }) =>
                    [x, y, width, height].map((v) => Math.round(v / unit)).join(','),
                )
                .sort()
                .join('|');
        }
        for (const unit of [1, 80]) {
            const layouts = new Map();
            const textLayouts = new Map();
            for (const { name, boxes } of templates) {
                const layout = signature(boxes, unit);
                const text = signature(
                    boxes.filter((b) => b.kind === 'text'),
                    unit,
                );
                assert.ok(!layouts.has(layout), name + ' / ' + layouts.get(layout));
                assert.ok(!textLayouts.has(text), name + ' / ' + textLayouts.get(text));
                layouts.set(layout, name);
                textLayouts.set(text, name);
            }
        }
    });

    it('모든 분류의 예시를 실제 영역·보관함·캔버스 형식으로 저장할 수 있다', async () => {
        const { templates, categories } =
            await import('../client/src/shared/region-templates/catalog.mjs');
        const { defaultLayout, defaultSections, validateSections } =
            await import('../shared/home-sections.mjs');
        const { validateLibrary } = await import('../shared/editor-library.mjs');
        const { canvasPayload } = await import('../shared/page-canvas.mjs');
        assert.equal(new Set(templates.map((e) => e.name)).size, templates.length);
        for (const key of Object.keys(categories))
            assert.ok(templates.filter((t) => t.category === key).length >= 50, categories[key]);
        for (const { name, boxes, category } of templates) {
            assert.ok(Object.hasOwn(categories, category));
            assert.deepEqual(JSON.parse(decodeURIComponent(canvasPayload(boxes))), boxes);
            const layout = [
                ...defaultLayout,
                { id: 'custom-1', width: 12, height: 0, label: name, boxes },
            ];
            assert.deepEqual(
                validateSections({ ...defaultSections, layout }).layout.at(-1).boxes,
                boxes,
            );
            assert.deepEqual(
                validateLibrary({ frames: [{ name, boxes }], layouts: [] }).frames[0].boxes,
                boxes,
            );
        }
    });
    it('그림 파일이 존재하고, 단색 면에는 6자리 색상 코드만 허용한다', async () => {
        const { templates } = await import('../client/src/shared/region-templates/catalog.mjs');
        const { panelColor, isPresetImage } = await import('../shared/banner-layout.mjs');
        const { validateCanvasBoxes } = await import('../shared/page-canvas.mjs');
        const fs = require('node:fs');
        const path = require('node:path');
        const images = templates.flatMap((t) => t.boxes.filter((b) => b.kind === 'image'));
        for (const { image } of images) {
            assert.ok(isPresetImage(image));
            if (!panelColor(image) && !['textbooks', 'questions'].includes(image))
                assert.ok(
                    fs.existsSync(
                        path.resolve(__dirname, '../client/src/assets/templates', image + '.svg'),
                    ),
                    image,
                );
        }
        assert.equal(panelColor('solid:#cCe125'), '#cCe125');
        for (const image of [
            'solid:red',
            'solid:#fff',
            'solid:#11223344',
            'solid:#12zz00',
            'solid:#111111;',
            '../books',
            'books.svg',
        ]) {
            assert.throws(() => validateCanvasBoxes([{ ...images[0], image }]));
        }
    });
});
