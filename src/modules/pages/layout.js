const { parse } = require('@wordpress/block-serialization-default-parser');
const { fail } = require('../../shared/helpers');

const groups = new Set(['core/group', 'core/columns', 'core/column', 'core/buttons']);
const align = {
    left: 'flex-start',
    right: 'flex-end',
    center: 'center',
    'space-between': 'space-between',
};
const vertical = { top: 'flex-start', center: 'center', bottom: 'flex-end', stretch: 'stretch' };
const dimension = /^\d+(?:\.\d+)?(?:px|em|rem|%|vw)$/;

// 행·그리드 배치는 저장된 태그가 아니라 구텐베르크 주석의 layout 속성에 있을 수 있다.
function layoutFor(block) {
    if (!groups.has(block.blockName)) return null;
    const { layout, style } = block.attrs || {};
    const gap = style?.spacing?.blockGap;
    if (!layout && !gap) return null;
    const type = layout?.type || 'flow';
    const css = {};
    if (type === 'flex') {
        css.display = 'flex';
        css['flex-wrap'] = layout.flexWrap === 'nowrap' ? 'nowrap' : 'wrap';
        css['flex-direction'] = layout.orientation === 'vertical' ? 'column' : 'row';
        if (Object.hasOwn(align, layout.justifyContent))
            css['justify-content'] = align[layout.justifyContent];
        if (Object.hasOwn(vertical, layout.verticalAlignment))
            css['align-items'] = vertical[layout.verticalAlignment];
    } else if (type === 'grid') {
        css.display = 'grid';
        const columns = Number(layout.columnCount);
        const fixed = Number.isInteger(columns) && columns >= 1 && columns <= 24;
        const minWidth = dimension.test(layout.minimumColumnWidth)
            ? layout.minimumColumnWidth
            : '12rem';
        css['grid-template-columns'] = fixed
            ? `repeat(${columns}, minmax(0, 1fr))`
            : `repeat(auto-fit, minmax(${minWidth}, 1fr))`;
    } else if (type === 'constrained') {
        if (dimension.test(layout.contentSize))
            css['--mathsite-content-width'] = layout.contentSize;
        if (dimension.test(layout.wideSize)) css['--mathsite-wide-width'] = layout.wideSize;
    } else if (!['default', 'flow'].includes(type)) return null;

    if (typeof gap === 'string' && dimension.test(gap)) css.gap = gap;
    if (gap && typeof gap === 'object') {
        if (dimension.test(gap.top)) css['row-gap'] = gap.top;
        if (dimension.test(gap.left)) css['column-gap'] = gap.left;
    }
    return { className: 'is-layout-' + type, css };
}

function publicBlocks(source) {
    const layouts = [];
    if (!source.includes('<!-- wp:')) return { html: source, layouts };
    function render(block, depth) {
        if (depth > 64) fail(400, '블록 중첩이 너무 깊습니다.');
        let next = 0;
        const html = block.innerContent
            .map((part) => part ?? render(block.innerBlocks[next++], depth + 1))
            .join('');
        const layout = layoutFor(block);
        if (!layout) return html;
        const index = layouts.push(layout) - 1;
        return html.replace(/^(\s*<[a-z][\w-]*)\b/i, '$1 data-mathsite-layout="' + index + '"');
    }
    return {
        html: parse(source)
            .map((block) => render(block, 0))
            .join(''),
        layouts,
    };
}

module.exports = { publicBlocks };
