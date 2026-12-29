import {
    canvasWidth,
    canvasHeight,
    validateBoxList,
    minWidth,
    minHeight,
    minSize,
    maxSize,
    isPresetImage,
} from '../../../../shared/banner-layout.mjs';
import { maxRegionParts, maxPartTextLength } from '../../../../shared/region-parts.mjs';
import { textBox } from './presets.mjs';

// 편집 대상을 선언한 요소와 공개 안내 본문만 읽는다. 목록 데이터나 폼 값은 대상이 아니다.
export function elements(root, source) {
    const targets = new Map();
    for (const node of root.querySelectorAll('[data-piece]')) targets.set(node.dataset.piece, node);
    if (source === 'intro' || source === 'qna') {
        const article = root.querySelector('.page-intro .page-body');
        article?.querySelectorAll('p, h2, h3, h4, li, a, img').forEach((node, index) => {
            if (
                targets.size < maxRegionParts &&
                !node.querySelector('a,img,li,button,input') &&
                !node.closest('.canvas-frame,[contenteditable],[data-piece]')
            )
                targets.set('body-' + index, node);
        });
    }
    return targets;
}
const round = Math.round;
function hex(color) {
    const rgb = color.match(/\d+/g);
    return rgb
        ? '#' +
              rgb
                  .slice(0, 3)
                  .map((n) => Number(n).toString(16).padStart(2, '0'))
                  .join('')
        : '#222222';
}
// 실제 화면의 값은 도구에 표시만 한다. 반응형 배치와 기본 서식은 덮어쓰지 않는다.
function sample(node, css, image) {
    const hover = {};
    const token = (key) => css.getPropertyValue(key).trim();
    if (token('--hover-bg')) hover.bg = token('--hover-bg');
    if (token('--hover-ink')) hover.color = token('--hover-ink');
    const defaults = {
        hover,
        radius: parseFloat(css.borderTopLeftRadius) || 0,
        opacity: round(Number(css.opacity) * 100),
        tracking: parseFloat(css.letterSpacing) || 0,
        leading: round((parseFloat(css.lineHeight) * 100) / parseFloat(css.fontSize)) || 115,
        transition: round(parseFloat(css.transitionDuration) * 1000) || 0,
    };
    const card = node.hasAttribute('data-card-caption') && node.closest('[data-card]');
    if (card) defaults.card = fillColor(getComputedStyle(card));
    if (image) {
        const photo = getComputedStyle(image);
        if (node.matches('.portrait-layer') && !image.matches('.custom-portrait')) {
            defaults.focusX = round((parseFloat(photo.left) * 100) / node.clientWidth) || 50;
            defaults.focusY = Math.abs(parseInt(photo.getPropertyValue('--crop')) || 0);
            defaults.fade = Number(photo.maskImage.match(/([0-9.]+)%/)?.[1]) || 0;
        } else {
            const [x, y] = photo.objectPosition.split(' ');
            defaults.focusX = parseInt(x);
            defaults.focusY = parseInt(y);
        }
    }
    const mark = node.matches('[data-piece="slogan"]') && node.querySelector('em');
    if (mark) {
        const line = getComputedStyle(mark, '::after');
        defaults.marker = true;
        defaults.line = 'curve';
        defaults.lineColor = hex(line.borderTopColor);
        defaults.lineWidth = round(parseFloat(line.borderTopWidth));
        defaults.lineAngle = -4;
    }
    return defaults;
}
function fillColor(css) {
    const color = css.backgroundColor;
    const alpha = Number(color.match(/,\s*([.\d]+)\)$/)?.[1] ?? 1);
    return color.startsWith('rgba') && alpha === 0 ? 'transparent' : hex(color);
}
// 선택 테두리만 그리기 위한 좌표. 계산한 CSS나 현재 표시 문구를 저장하지 않는다.
function position(node, frame) {
    const r = node.getBoundingClientRect();
    const xUnit = canvasWidth / frame.width,
        yUnit = canvasHeight / frame.height;
    return {
        x: round((r.left - frame.left) * xUnit),
        y: round((r.top - frame.top) * yUnit),
        width: Math.max(1, round(r.width * xUnit)),
        height: Math.max(1, round(r.height * yUnit)),
    };
}
export function measure(root, targets) {
    const frame = root.parentElement.getBoundingClientRect();
    if (!frame.width || !frame.height) return [];
    const items = [];
    for (const [part, node] of targets) {
        const r = node.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const image = node.matches('form.site-search')
            ? null
            : node.matches('img')
              ? node
              : node.querySelector('img');
        const css = getComputedStyle(node);
        const name = node.matches('form.site-search')
            ? node.querySelector('input').placeholder
            : node.textContent.trim();
        if (!image && (!name || name.length > maxPartTextLength)) continue;
        const box = image
            ? {
                  kind: 'image',
                  image: image.getAttribute('src'),
                  alt: image.alt || (part === 'guide-art' ? '안내 삽화' : '사진'),
                  fit: getComputedStyle(image).objectFit === 'cover' ? 'cover' : 'contain',
              }
            : {
                  ...textBox(name, 0, 0, 0, 0, round(parseFloat(css.fontSize)), hex(css.color)),
                  bold: Number(css.fontWeight) >= 600,
                  italic: css.fontStyle === 'italic',
                  underline: css.textDecorationLine.includes('underline'),
                  align: ['center', 'right'].includes(css.textAlign) ? css.textAlign : 'left',
              };
        // 기능 버튼도 서식과 위치를 편집하되 원래 클릭 동작은 유지한다.
        if (node.dataset.galleryStep) {
            box.link = { action: node.dataset.galleryStep };
            box.required = true;
        } else if (node.matches('button,form.site-search,[data-field-label]')) box.kind = 'button';
        if (node.hasAttribute('data-live')) box.live = true;
        box.sample = sample(node, css, image);
        if (!image) {
            box.highlight = fillColor(css);
            box.fillOpacity = css.backgroundColor.startsWith('rgba')
                ? round(100 * Number(css.backgroundColor.split(',').at(-1).slice(0, -1)))
                : 100;
            box.borderStyle = ['dashed', 'dotted', 'solid'].includes(css.borderTopStyle)
                ? css.borderTopStyle
                : 'none';
            box.borderWidth = round(parseFloat(css.borderTopWidth)) || 2;
            box.borderColor = hex(css.borderTopColor);
        }
        const anchor = node.closest('a');
        if (anchor)
            box.link = { to: anchor.getAttribute('href'), newTab: anchor.target === '_blank' };
        items.push({ ...box, part, ...position(node, frame) });
    }
    return items;
}

// 문구 길이·글꼴이 바뀌면 이웃 요소까지 다시 배치될 수 있다.
export function reflow(root, targets, bases) {
    const frame = root.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    for (const b of bases) Object.assign(b, position(targets.get(b.part), frame));
}

export function handles(bases, parts = {}) {
    return bases.flatMap((b) => {
        const patch = parts[b.part] || {};
        if (patch.hidden && b.kind !== 'button' && !b.required) return [];
        const { dx = 0, dy = 0, sx = 1, sy = 1, ...style } = patch;
        const width = round(b.width * sx),
            height = round(b.height * sy);
        return [
            {
                ...b,
                ...style,
                origin: b,
                width,
                height,
                x: b.x + dx + round((b.width - width) / 2),
                y: b.y + dy + round((b.height - height) / 2),
            },
        ];
    });
}

const fields = [
    'text',
    'size',
    'color',
    'font',
    'bold',
    'italic',
    'underline',
    'align',
    'highlight',
    'design',
    'fillOpacity',
    'borderStyle',
    'borderWidth',
    'borderColor',
    'rotation',
    'link',
    'rules',
    'startHidden',
    'image',
    'alt',
    'fit',
];
function difference(base, box) {
    const patch = {};
    for (const field of fields) {
        if (box[field] !== undefined && JSON.stringify(box[field]) !== JSON.stringify(base[field]))
            patch[field] = box[field];
    }
    if (patch.fillOpacity != null && box.highlight) patch.highlight = box.highlight;
    const dx = box.x - base.x - round((base.width - box.width) / 2);
    const dy = box.y - base.y - round((base.height - box.height) / 2);
    if (dx) patch.dx = dx;
    if (dy) patch.dy = dy;
    if (box.width !== base.width) patch.sx = box.width / base.width;
    if (box.height !== base.height) patch.sy = box.height / base.height;
    return patch;
}

// 원래 요소의 변경분과 새로 삽입한 상자를 분리한다.
export function splitChanges(bases, next, previous) {
    const parts = { ...previous };
    for (const base of bases) {
        const box = next.find((b) => b.part === base.part);
        const patch = box
            ? difference(box.origin ?? base, box)
            : base.kind === 'button' || base.required
              ? {}
              : { hidden: true };
        if (Object.keys(patch).length) parts[base.part] = patch;
        else delete parts[base.part];
    }
    return { boxes: next.filter((b) => !b.part), parts };
}

// 원본의 편집용 식별자와 계산값은 복사하지 않는다. 기능 버튼·외부 사진은 복제 대상에서 제외한다.
export function copyBoxes(boxes, selected) {
    const result = [];
    for (const [i, box] of boxes.entries()) {
        if (!selected.includes(i)) continue;
        if (box.kind === 'button' || box.required) continue;
        if (!box.part) {
            result.push({ ...box });
            continue;
        }
        const { part, origin, sample, live, ...copy } = box;
        copy.width = Math.max(minWidth, copy.width);
        copy.height = Math.max(minHeight, copy.height);
        if (copy.kind === 'text') copy.size = Math.max(minSize, Math.min(copy.size, maxSize));
        else if (copy.image === origin?.image && isPresetImage(part)) copy.image = part;
        try {
            result.push(...validateBoxList([copy]));
        } catch {
            return [];
        }
    }
    return result;
}
