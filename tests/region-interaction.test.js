const assert = require('node:assert/strict');

describe('영역 전체의 반응과 안내', function () {
    const interaction = {
        base: { bg: '#ffffff' },
        hover: { bg: '#f1f1ff', borderColor: '#1362ab', zoom: 105 },
        active: { shadow: 'soft', zoom: 95 },
        selected: { shadow: 'raised' },
        note: '수업 시간은 공지에서 확인하세요.',
        transition: 180,
    };
    it('기존 영역에 기본 설정을 추가하지 않고 네 상태를 배치와 보관함에 그대로 유지한다', async () => {
        const { defaultLayout, validateLayout } = await import('../shared/home-sections.mjs');
        const { validateLibrary } = await import('../shared/editor-library.mjs');
        assert.deepEqual(validateLayout(defaultLayout), defaultLayout);
        const layout = defaultLayout.map((item) =>
            item.id === 'intro' ? { ...item, interaction } : item,
        );
        const library = { layouts: [{ name: '시험', layout }], frames: [] };
        assert.deepEqual(validateLayout(layout), layout);
        assert.deepEqual(validateLibrary(library), library);
    });
    it('하위 화면의 필수 입력 영역에 안내만 적용해도 폼 숨김은 허용하지 않는다', async () => {
        const {
            pageLayouts: { login },
        } = await import('../shared/page-layouts.mjs');
        const layout = login.defaultLayout.map((item) =>
            item.id === 'body' ? { ...item, interaction: { note: '로그인 안내' } } : item,
        );
        assert.deepEqual(login.validate({ layout }).layout, layout);
        const form = layout.find((item) => item.id === 'body');
        assert.ok(form);
        form.hidden = true;
        assert.throws(() => login.validate({ layout }));
    });
    it('내용 덮어쓰기, 투명화, 비정상 수치와 마크업을 거절한다', async () => {
        const { regionOptions, noteLimit } = await import('../shared/region-options.mjs');
        for (const invalid of [
            [],
            null,
            {},
            { transition: 100 },
            { hover: {} },
            { hover: { color: '#eeeeee' } },
            { active: { borderColor: 'red' } },
            { base: { bg: 'url(bad)' } },
            { selected: { opacity: 0 } },
            { selected: { text: '덮어쓰기' } },
            { hover: { zoom: 106 } },
            { active: { zoom: 0 } },
            { selected: { shadow: 'big' } },
            { ...interaction, transition: 2001 },
            { note: '  ' },
            { note: '<a>' },
            { note: '두\n줄' },
            { note: '가'.repeat(noteLimit + 1) },
            { note: '안내', href: '/' },
        ])
            assert.throws(() => regionOptions({ interaction: invalid }), /영역 반응/);
    });
});
