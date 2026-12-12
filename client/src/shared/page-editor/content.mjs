import { normalizeLegacyImageUrls } from '../../../../shared/page-images.mjs';
import { createBlock, parse, serialize } from '@wordpress/blocks';
import {
    canvasBlockName,
    canvasMarkup,
    validateCanvasBoxes,
} from '../../../../shared/page-canvas.mjs';
import DOMPurify from 'dompurify';

// 편집 중에는 원문을 보존하고 미리보기로 DOM에 삽입하는 복사본만 정제한다.
export function previewHtml(raw) {
    // 자유 배치 원문은 Gutenberg 주석이므로 HTML 정제 전에 공개 화면과 같은 자리표시자로 바꾼다.
    const html = raw.replace(/<!--\s*wp:mathsite\/canvas\s+(\{[\s\S]*?\})\s*\/-->/g, (_, json) => {
        try {
            return canvasMarkup(JSON.parse(json).boxes);
        } catch {
            return '';
        }
    });
    return DOMPurify.sanitize(normalizeLegacyImageUrls(html), {
        USE_PROFILES: { html: true },
        FORBID_TAGS: [
            'form',
            'input',
            'button',
            'style',
            'iframe',
            'object',
            'embed',
            'link',
            'meta',
        ],
    });
}

// 본문에는 상자 데이터만 저장하고 공개 화면에서 보여 줄 HTML은 서버가 생성한다.
export const canvasSettings = {
    apiVersion: 3,
    title: '자유 배치',
    icon: 'layout',
    category: 'design',
    attributes: { boxes: { type: 'array' } },
    supports: { html: false, customClassName: false, reusable: false },
    save: () => null,
};

// 페이지 본문만 편집한다. 로그인·회원·강좌 기능은 기존 React/API가 담당한다.
export const CONTENT_BLOCKS = [
    canvasBlockName,
    'core/paragraph',
    'core/heading',
    'core/image',
    'core/list',
    'core/list-item',
    'core/quote',
    'core/group',
    'core/columns',
    'core/column',
    'core/separator',
    'core/spacer',
];
const allowed = new Set(CONTENT_BLOCKS);
const existingButtons = new Set(['core/button', 'core/buttons']);
const marker = /<!--\s*(\/?)wp:([\w/-]+)([\s\S]*?)-->/g;
const snapshot = (block) =>
    JSON.stringify({
        name: block.name,
        attributes: block.attributes,
        innerBlocks: (block.innerBlocks || []).map(snapshot),
    });

// Gutenberg 블록 주석·공백은 고치지 않은 구역의 원문으로 돌려준다.
function splitContent(raw) {
    const parts = [];
    const stack = [];
    let cursor = 0;
    let start = 0;
    let type = '';
    for (const match of raw.matchAll(marker)) {
        const closing = Boolean(match[1]);
        const single = /\/\s*$/.test(match[3]);
        if (!stack.length && !closing) {
            const before = raw.slice(cursor, match.index);
            if (before.trim()) {
                parts.push({ raw: before, type: 'html' });
                start = match.index;
            } else start = cursor;
            type = match[2];
        }
        if (closing) {
            if (stack.pop() !== match[2]) throw new Error('페이지 블록 구조를 확인해 주세요.');
        } else if (!single) stack.push(match[2]);
        if (!stack.length) {
            const end = match.index + match[0].length;
            parts.push({ raw: raw.slice(start, end), type });
            cursor = end;
        }
    }
    if (stack.length) throw new Error('페이지 블록 구조를 확인해 주세요.');
    const tail = raw.slice(cursor);
    if (tail.trim()) parts.push({ raw: tail, type: 'html' });
    else if (parts.length) parts[parts.length - 1].raw += tail;
    return parts;
}

function unsafeMarkup(html) {
    const root = document.createElement('template');
    root.innerHTML = html;
    return [...root.content.querySelectorAll('*')].some(
        (element) =>
            /^(SCRIPT|IFRAME|FORM|INPUT|BUTTON|OBJECT|EMBED|STYLE|LINK|META)$/.test(
                element.tagName,
            ) ||
            element.getAttribute('role') === 'button' ||
            [...element.attributes].some(
                ({ name, value }) =>
                    /^on/i.test(name) ||
                    name === 'srcdoc' ||
                    (['href', 'src', 'xlink:href'].includes(name) &&
                        /^\s*(javascript|vbscript|data):/i.test(value)),
            ),
    );
}

function supported(block) {
    return (
        allowed.has(block.name) &&
        block.isValid !== false &&
        !block.attributes?.metadata?.bindings &&
        !block.attributes?.ref
    );
}

function validAttributes(raw) {
    try {
        for (const [, closing, , value] of raw.matchAll(marker)) {
            const attributes = value.trim().replace(/\/$/, '').trim();
            if (!closing && attributes) {
                const object = JSON.parse(attributes);
                if (!object || typeof object !== 'object' || Array.isArray(object)) return false;
            }
        }
        return true;
    } catch {
        return false;
    }
}

function normalizeImage(block) {
    if (block.name === 'core/image' && typeof block.attributes.url === 'string')
        block.attributes = {
            ...block.attributes,
            url: normalizeLegacyImageUrls(block.attributes.url),
        };
    (block.innerBlocks || []).forEach(normalizeImage);
}

// UI 모듈이 기본 블록을 등록한 뒤 호출한다. HTTP/React 상태를 이 파일에 넣지 않는다.
export function createContent(raw) {
    const records = new Map();
    const protectedIds = new Set();
    const protectedHtml = new Map();
    const retainedButtons = new Set();
    const parts = splitContent(raw);
    function remember(block, original) {
        const record = {
            raw: original,
            snapshot: snapshot(block),
            name: block.name,
            action: JSON.stringify(
                ['url', 'linkTarget', 'rel'].map((key) => block.attributes[key]),
            ),
        };
        records.set(block.clientId, record);
        const opening = original.match(/^\s*<!--\s*wp:[\w/-]+[\s\S]*?-->/);
        const closing = original.match(/<!--\s*\/wp:[\w/-]+\s*-->\s*$/);
        const children = block.innerBlocks || [];
        const childParts =
            children.length && opening && closing
                ? splitContent(original.slice(opening[0].length, closing.index)).filter(
                      (part) => part.type !== 'html',
                  )
                : [];
        const existingButton = existingButtons.has(block.name) && block.isValid !== false;
        if (existingButton) retainedButtons.add(block.clientId);
        let editable =
            (supported(block) || existingButton) &&
            validAttributes(original) &&
            !unsafeMarkup(original);
        if (children.length !== childParts.length) editable = false;
        children.forEach((child, index) => {
            if (!remember(child, childParts[index]?.raw ?? serialize(child))) editable = false;
        });
        if (!editable) {
            protectedIds.add(block.clientId);
            protectedHtml.set(block.clientId, original);
        }
        return editable;
    }
    const blocks = parts.map((part) => {
        let parsed;
        try {
            parsed = part.type !== 'html' ? parse(part.raw) : [];
        } catch {
            parsed = [];
        }
        const block =
            parsed.length === 1 ? parsed[0] : createBlock('core/html', { content: part.raw });
        normalizeImage(block);
        remember(block, part.raw);
        return block;
    });
    const originalIds = blocks.map((block) => block.clientId);
    function saveBlock(block) {
        const record = records.get(block.clientId);
        if (record?.snapshot === snapshot(block)) return record.raw;
        if (
            protectedIds.has(block.clientId) ||
            (!supported(block) && !retainedButtons.has(block.clientId))
        )
            throw new Error('기존 기능 버튼·확장 블록은 변경하거나 새로 추가할 수 없습니다.');
        const output = serialize(block);
        if (unsafeMarkup(output))
            throw new Error('페이지 본문에는 글·사진 블록만 사용할 수 있습니다.');
        // 부모의 서식을 바꿔도 고치지 않은 자식 블록 원문은 유지한다.
        let cursor = 0;
        let result = '';
        for (const child of block.innerBlocks || []) {
            const canonical = serialize(child);
            const index = output.indexOf(canonical, cursor);
            if (!canonical || index < 0) throw new Error('하위 블록 원문을 확인해 주세요.');
            result += output.slice(cursor, index) + saveBlock(child);
            cursor = index + canonical.length;
        }
        return result + output.slice(cursor);
    }
    return {
        blocks,
        protectedIds,
        protectedHtml,
        serialize(nextBlocks) {
            const seen = new Set();
            function check(items) {
                for (const block of items) {
                    if (seen.has(block.clientId)) throw new Error('중복된 블록을 확인해 주세요.');
                    seen.add(block.clientId);
                    if (block.name === canvasBlockName) validateCanvasBoxes(block.attributes.boxes);
                    const record = records.get(block.clientId);
                    if (
                        retainedButtons.has(block.clientId) &&
                        (block.name !== record.name ||
                            JSON.stringify(
                                ['url', 'linkTarget', 'rel'].map((key) => block.attributes[key]),
                            ) !== record.action)
                    )
                        throw new Error('기존 버튼의 연결 주소와 동작은 변경할 수 없습니다.');
                    if (protectedIds.has(block.clientId) && record.snapshot !== snapshot(block))
                        throw new Error('보호된 기존 블록은 수정할 수 없습니다.');
                    if (!record && !supported(block))
                        throw new Error('새 기능 버튼·폼·확장 블록은 추가할 수 없습니다.');
                    check(block.innerBlocks || []);
                }
            }
            check(nextBlocks);
            if ([...protectedIds].some((id) => !seen.has(id)))
                throw new Error('보호된 기존 블록은 삭제할 수 없습니다.');
            if ([...retainedButtons].some((id) => !seen.has(id)))
                throw new Error('기존 기능 버튼은 삭제할 수 없습니다.');
            if (
                nextBlocks.length === blocks.length &&
                nextBlocks.every(
                    (block, index) =>
                        block.clientId === originalIds[index] &&
                        records.get(block.clientId)?.snapshot === snapshot(block),
                )
            )
                return raw;
            return nextBlocks.map(saveBlock).join('\n\n');
        },
    };
}
