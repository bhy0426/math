const { normalizeLegacyImageUrls } = require('../../../shared/page-images.mjs');
const { canvasBlockName, canvasPayload } = require('../../../shared/page-canvas.mjs');
const { randomUUID } = require('node:crypto');
const sanitizeHtml = require('sanitize-html');
const { fail } = require('../../shared/helpers');
const { publicBlocks } = require('./layout');

// 구텐베르크 원문은 편집기에 돌려주고 학생에게는 허용된 본문 HTML만 제공한다.
const length =
    /^(?:auto|normal|none|0|(?:\d+(?:\.\d+)?(?:px|%|em|rem|vh|vw|ch))(?:\s+(?:0|\d+(?:\.\d+)?(?:px|%|em|rem|vh|vw|ch))){0,3}|var\(--wp--[\w-]+\))$/i;
const color = /^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d.,%\s/]+\)|var\(--wp--[\w-]+\))$/i;
const styles = {
    display: [/^(flex|grid)$/],
    'flex-wrap': [/^(nowrap|wrap)$/],
    'flex-direction': [/^(row|column)$/],
    'justify-content': [/^(flex-start|flex-end|center|space-between)$/],
    'align-items': [/^(flex-start|flex-end|center|stretch)$/],
    'grid-template-columns': [
        /^repeat\((?:[1-9]\d?|auto-fit),\s*minmax\((?:0|\d+(?:\.\d+)?(?:px|em|rem|%|vw)),\s*1fr\)\)$/,
    ],
    '--mathsite-content-width': [length],
    '--mathsite-wide-width': [length],
    color: [color],
    'background-color': [color],
    'border-color': [color],
    'border-style': [/^(solid|dashed|dotted|double|none)$/],
    'text-align': [/^(left|right|center|justify|start|end)$/],
    'vertical-align': [/^(top|middle|bottom|baseline)$/],
    'aspect-ratio': [/^(?:auto|\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)$/],
    'object-fit': [/^(cover|contain|fill|scale-down|none)$/],
    'font-weight': [/^(?:normal|bold|[1-9]00)$/],
    'font-style': [/^(normal|italic)$/],
    'line-height': [length, /^\d+(?:\.\d+)?$/],
};
for (const property of [
    'width',
    'max-width',
    'min-height',
    'height',
    'font-size',
    'border-width',
    'border-radius',
    'flex-basis',
    'gap',
    'row-gap',
    'column-gap',
    'letter-spacing',
    'padding',
    'margin',
    ...['padding', 'margin'].flatMap((type) =>
        ['top', 'bottom', 'left', 'right'].map((side) => type + '-' + side),
    ),
]) {
    styles[property] = [length];
}

const policy = {
    allowedTags: [
        'p',
        'span',
        'a',
        'br',
        'hr',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'strong',
        'em',
        'b',
        'i',
        'u',
        's',
        'del',
        'ins',
        'code',
        'pre',
        'sub',
        'sup',
        'mark',
        'div',
        'section',
        'figure',
        'figcaption',
        'img',
        'ul',
        'ol',
        'li',
        'blockquote',
        'cite',
        'table',
        'thead',
        'tbody',
        'tfoot',
        'tr',
        'th',
        'td',
        'caption',
    ],
    allowedAttributes: {
        '*': ['class', 'id', 'style', 'dir', 'lang', 'aria-label'],
        div: ['data-mathsite-canvas'],
        a: ['href', 'target', 'rel', 'title'],
        img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'decoding', 'title'],
        ol: ['type', 'start', 'reversed'],
        li: ['value'],
        th: ['scope', 'colspan', 'rowspan'],
        td: ['colspan', 'rowspan'],
    },
    allowedStyles: { '*': styles },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    allowProtocolRelative: false,
};

function renderPageHtml(source, previousHtml = '', canvases = []) {
    const normalized = normalizeLegacyImageUrls(source);
    // 기존 공개 본문에만 있던 반응형 이미지 주소도 같은 사진을 편집할 때 이어 쓴다.
    const variants = new Map();
    if (previousHtml) {
        sanitizeHtml(previousHtml, {
            ...policy,
            onOpenTag(tag, attrs) {
                if (tag !== 'img' || !attrs.src || !attrs.srcset) return;
                const responsive = { srcset: attrs.srcset };
                if (attrs.sizes) responsive.sizes = attrs.sizes;
                variants.set(attrs.src, responsive);
            },
        });
    }
    // 원문 HTML이 직접 상자 데이터를 지정하지 못하도록 이번 렌더에서 발급한 표식만 교체한다.
    const slots = new Map();
    const { html, layouts } = publicBlocks(normalized, (boxes) => {
        const key = randomUUID();
        try {
            slots.set(key, canvasPayload(boxes));
        } catch (error) {
            fail(400, error.message);
        }
        canvases.push({ boxes });
        return `<div data-mathsite-canvas="${key}"></div>`;
    });
    return sanitizeHtml(html, {
        ...policy,
        transformTags: {
            '*': (tagName, attrs) => {
                if (Object.hasOwn(attrs, 'data-mathsite-canvas')) {
                    const payload = slots.get(attrs['data-mathsite-canvas']);
                    if (!payload) fail(400, '자유 배치 영역은 편집기 블록으로 추가하세요.');
                    attrs['data-mathsite-canvas'] = payload;
                }
                const layout = layouts[Number(attrs['data-mathsite-layout'])];
                if (layout) {
                    attrs.class = [attrs.class, layout.className].filter(Boolean).join(' ');
                    const declarations = Object.entries(layout.css).map(
                        ([name, value]) => name + ':' + value,
                    );
                    attrs.style = [attrs.style, ...declarations].filter(Boolean).join(';');
                }
                return { tagName, attribs: attrs };
            },
            img: (tagName, attrs) => ({
                tagName,
                attribs: { ...variants.get(attrs.src), ...attrs },
            }),
        },
    });
}

function buttonActions(source) {
    const actions = [];
    for (const [, name, attributes] of source.matchAll(/<!--\s*wp:([\w/-]+)([\s\S]*?)-->/g)) {
        if (name === 'button' || name === 'buttons') actions.push('block:' + name);
        // PHP가 HTML을 생성하는 확장 블록은 원문만으로 재현할 수 없다. 기존 저장본은 유지한다.
        const selfClosing = /\/\s*$/.test(attributes);
        if (name === canvasBlockName && !selfClosing)
            fail(400, '자유 배치 영역의 저장 형식을 확인하세요.');
        if (selfClosing && name !== canvasBlockName)
            fail(
                422,
                '서버 확장 블록이 있어 본문을 다시 만들 수 없습니다. 기존 내용은 보존됩니다.',
            );
    }
    sanitizeHtml(source, {
        ...policy,
        onOpenTag(tag, attrs) {
            if (
                [
                    'script',
                    'iframe',
                    'object',
                    'embed',
                    'form',
                    'input',
                    'button',
                    'style',
                    'link',
                    'meta',
                    'svg',
                    'math',
                ].includes(tag) ||
                Object.keys(attrs).some((name) => /^on/i.test(name) || name === 'srcdoc') ||
                ['href', 'src', 'xlink:href'].some((name) =>
                    /^(?:javascript|vbscript|data):/i.test(
                        (attrs[name] || '').replace(/[\u0000-\u0020]/g, ''),
                    ),
                )
            ) {
                fail(400, '페이지에는 글·사진 블록만 저장할 수 있습니다.');
            }
            if (
                attrs.role === 'button' ||
                (tag === 'a' &&
                    /(?:^|\s)(?:wp-block-button__link|wp-element-button)(?:\s|$)/.test(
                        attrs.class || '',
                    ))
            ) {
                actions.push(
                    JSON.stringify([tag, attrs.href || '', attrs.target || '', attrs.rel || '']),
                );
            }
        },
    });
    return actions.sort();
}

function validatePageContent(original, content) {
    const before = buttonActions(original);
    const after = buttonActions(content);
    if (before.length !== after.length || before.some((action, index) => action !== after[index]))
        fail(400, '기존 기능 버튼의 연결·개수는 변경할 수 없습니다.');
}

module.exports = { renderPageHtml, validatePageContent };
