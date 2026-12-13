const assert = require('node:assert/strict');
const { register } = require('node:module');
const { pathToFileURL } = require('node:url');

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

    it('자유 배치 이동은 폭에 비례하고 영역 순서를 바꿔도 저장 좌표는 유지한다', async () => {
        const { dragFree, regionStyle } =
            await import('../client/src/pages/home/free-position.mjs');
        const { moveRegion } = await import('../client/src/pages/home/regions.mjs');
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

    it('자유 영역 크기를 바꿀 때 왼쪽 위는 고정하고 오른쪽 경계를 지킨다', async () => {
        const { dragFree } = await import('../client/src/pages/home/free-position.mjs');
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
        const { alignRegion } = await import('../client/src/pages/home/free-position.mjs');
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
        const { dragFree } = await import('../client/src/pages/home/free-position.mjs');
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
        const { dragFree } = await import('../client/src/pages/home/free-position.mjs');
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

    it('기본 영역 사본은 최초 원본을 참조하고 자유 영역은 독립적으로 복제한다', async () => {
        const { copyRegion, removeRegion, layerTargets } =
            await import('../client/src/pages/home/regions.mjs');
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
        const { moveRegion, regionSize, nextRegionId, homeRequest } =
            await import('../client/src/pages/home/regions.mjs');
        const { defaultLayout, defaultSections, maxCustomSections } =
            await import('../shared/home-sections.mjs');
        const moved = moveRegion(defaultLayout, 1, 0);
        assert.equal(defaultLayout[0].id, 'banners');
        assert.equal(moved[0].id, 'shortcuts');
        assert.deepEqual(moveRegion(moved, 0, 1), defaultLayout);
        assert.deepEqual(regionSize(1, -10), { width: 4, height: 0 });
        assert.deepEqual(regionSize(22, 2000), { width: 12, height: 1200 });
        const request = homeRequest({ ...defaultSections, layout: moved }, 6);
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

    it('여섯 페이지의 기본 틀 3종은 독립적이고 기존 문단을 보존한 채 다시 열린다', async () => {
        const { pageBoxes, layouts } =
            await import('../client/src/shared/canvas-editor/presets.mjs');
        const original = content.createContent(paragraph);
        for (const slug of ['home', 'info', 'courses', 'boards', 'login', 'register']) {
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
            await import('../client/src/shared/page-editor/media.js');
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
        const { gutenbergMediaRequest, listPageImages } =
            await import('../client/src/shared/page-editor/media.js');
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
