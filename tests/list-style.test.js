const assert = require('node:assert/strict');

describe('관리 버튼의 서식과 동작 분리', function () {
    let pageActions;
    before(async () => {
        ({ pageActions } = await import('../shared/page-actions.mjs'));
    });
    it('강좌·영상·공지·답변 버튼에서 세 상태를 모두 보존하고 기존 위치 또는 숨김도 허용한다', () => {
        const design = {
            color: '#ffffff',
            bg: '#112233',
            borderColor: '#ff2288',
            radius: 0,
            hover: { color: '#084060', radius: 10 },
            active: { bg: '#808080', radius: 80 },
        };
        for (const { initial, validate } of Object.values(pageActions)) {
            const custom = { button: { ...initial.button, slot: 'bottom', x: 23, design } };
            assert.deepEqual(validate(custom), custom);
            assert.deepEqual(validate(initial), initial);
            assert.deepEqual(validate({ button: null }), { button: null });
        }
    });
    it('버튼 ID·기능·주소를 서식에 담거나 범위를 벗어난 값을 넣으면 저장할 수 없다', () => {
        const { initial, validate } = pageActions.boards;
        for (const design of [
            null,
            [],
            {},
            { radius: 81 },
            { radius: -1 },
            { radius: '1' },
            { color: 'red' },
            { bg: 'url(example)' },
            { hover: {} },
            { active: { active: {} } },
            { hover: { url: '/courses' } },
            { active: { id: 'create-course' } },
            { action: 'delete' },
        ]) {
            assert.throws(() => validate({ button: { ...initial.button, design } }), /버튼의 서식/);
        }
    });
});

describe('목록 서식과 실제 목록 분리', function () {
    let pages, home, library;
    before(async () => {
        ({ pageLayouts: pages } = await import('../shared/page-layouts.mjs'));
        home = await import('../shared/home-sections.mjs');
        ({ validateLibrary: library } = await import('../shared/editor-library.mjs'));
    });
    function apply(layout, id, listStyle) {
        return layout.map((item) => (item.id === id ? { ...item, listStyle } : item));
    }

    it('기존 문서는 변경하지 않고 메인 강좌·공지는 사본에도 각각 저장한다', () => {
        const base = home.defaultLayout;
        assert.deepEqual(home.validateLayout(base), base);
        const layout = apply(base, 'courses', { design: 'card', columns: 2, hidden: ['teacher'] });
        layout.push({
            id: 'custom-1',
            source: 'courses',
            width: 6,
            height: 0,
            listStyle: { design: 'line' },
        });
        const saved = home.validateLayout(apply(layout, 'boards', { hidden: ['pin'] }));
        assert.deepEqual(saved, apply(layout, 'boards', { hidden: ['pin'] }));
        assert.equal(saved.at(-1).listStyle.design, 'line');
        assert.equal(saved.find((r) => r.id === 'courses').listStyle.design, 'card');
        assert.throws(
            () => home.validateLayout(apply(base, 'banners', { design: 'card' })),
            /목록 서식/,
        );
    });

    it('하위 화면의 목록과 배치 보관함은 같은 표시 항목과 색상 규칙을 사용한다', () => {
        for (const [slug, id, hidden] of [
            ['courses', 'body', 'teacher'],
            ['course-detail', 'body', 'cover'],
            ['boards', 'list', 'pin'],
            ['qna', 'questions', 'number'],
            ['teacher', 'curriculum', 'topic'],
        ]) {
            const page = pages[slug];
            const layout = apply(page.defaultLayout, id, {
                design: 'soft',
                gap: 0,
                padding: 32,
                radius: 4,
                size: 18,
                title: '#123456',
                background: '#abcdef',
                hover: '#F4FAFE',
                border: '#123456',
                hidden: [hidden],
            });
            assert.deepEqual(page.validate({ layout }), { layout });
            const archive = { layouts: [{ name: '목록', layout }], frames: [] };
            assert.deepEqual(library(archive, page.library.schema), archive);
        }
    });

    it('임의 본문·스타일·숨김 필드와 다른 화면의 같은 body를 거절한다', () => {
        for (const value of [
            null,
            {},
            [],
            { design: 'custom' },
            { title: '회원 이름' },
            { payload: '글 내용' },
            { columns: 4 },
            { padding: -1 },
            { size: 13.5 },
            { gap: '4' },
            { radius: 25 },
            { background: 'url(example)' },
            { hidden: ['teacher', 'teacher'] },
            { hidden: ['permission'] },
            { hidden: ['title'] },
            { hidden: [['teacher']] },
        ]) {
            assert.throws(
                () =>
                    pages.courses.validate({
                        layout: apply(pages.courses.defaultLayout, 'body', value),
                    }),
                /목록 서식/,
            );
        }
        for (const [slug, id, value] of [
            ['profile', 'body', { design: 'line' }],
            ['boards', 'detail', { size: 20 }],
            ['qna', 'questions', { hidden: ['pin'] }],
            ['teacher', 'curriculum', { columns: 2 }],
        ]) {
            const page = pages[slug];
            assert.throws(
                () => page.validate({ layout: apply(page.defaultLayout, id, value) }),
                /목록 서식/,
            );
        }
    });
});
