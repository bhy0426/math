import { bindObjectEvents, canvasEntries } from './object-events';
import { paintDesign } from './object-design';
import { useLayoutEffect, useState } from 'react';
import { canvasTarget } from '../../../../shared/banner-links.mjs';
import { canvasHeight, canvasWidth } from '../../../../shared/banner-layout.mjs';
import { elements, measure, reflow } from './region-parts.mjs';
import { photoUrl } from './CanvasView';

// 원문에 붙어 있는 강조, 줄바꿈, 사진 넘기기 버튼을 유지한다. HTML은 입력받지 않는다.
function writeText(node, text, undo) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const runs = [];
    while (walker.nextNode()) runs.push(walker.currentNode);
    for (const [i, run] of runs.entries()) {
        const old = run.data;
        const cut = i === runs.length - 1 ? text.length : Math.min(old.length, text.length);
        const value = text.slice(0, cut);
        text = text.slice(cut);
        run.data = value;
        undo.push(() => {
            if (run.data === value) run.data = old;
        });
    }
}

function transform(node, p, root) {
    const css = node.style;
    css.translate =
        ((p.dx || 0) * root.clientWidth) / canvasWidth +
        'px ' +
        ((p.dy || 0) * root.clientHeight) / canvasHeight +
        'px';
    if (p.rotation) css.rotate = p.rotation + 'deg';
    if (p.sx || p.sy) css.scale = (p.sx ?? 1) + ' ' + (p.sy ?? 1);
}

function paint(node, p, undo, mode, gallery) {
    const attr = (el, key, value) => {
        const old = el.getAttribute(key);
        const set = (v) => (v == null ? el.removeAttribute(key) : el.setAttribute(key, v));
        set(value);
        undo.push(() => {
            if (el.getAttribute(key) === value) set(old);
        });
    };
    const css = node.style;
    const style = css.cssText;
    undo.push(() => {
        css.cssText = style;
    });
    if (p.hidden && !node.matches('button,form.site-search,[data-field-label]')) {
        css.visibility = 'hidden';
        return;
    }
    if ((p.dx || p.dy || p.rotation || p.sx || p.sy) && getComputedStyle(node).display === 'inline')
        css.display = 'inline-block';
    if (p.text != null && node.matches('form.site-search'))
        attr(node.querySelector('input'), 'placeholder', p.text);
    else if (p.text != null && !node.hasAttribute('data-live')) writeText(node, p.text, undo);
    if (p.color) css.color = p.color;
    if (p.size) css.fontSize = p.size + 'px';
    if (p.bold != null) css.fontWeight = p.bold ? '750' : '400';
    if (p.italic != null) css.fontStyle = p.italic ? 'italic' : 'normal';
    if (p.underline != null) css.textDecoration = p.underline ? 'underline' : 'none';
    if (p.font)
        css.fontFamily = {
            sans: 'Pretendard, sans-serif',
            serif: 'Batang,serif',
            mono: 'Consolas,monospace',
        }[p.font];
    if (p.align) css.textAlign = p.align;
    if (p.borderStyle) css.borderStyle = p.borderStyle;
    if (p.borderWidth) css.borderWidth = p.borderWidth + 'px';
    if (p.borderColor) css.borderColor = p.borderColor;
    if (p.highlight)
        css.backgroundColor =
            p.highlight === 'transparent'
                ? 'transparent'
                : p.highlight +
                  Math.round((p.fillOpacity ?? 100) * 2.55)
                      .toString(16)
                      .padStart(2, '0');
    const img = node.matches('img') ? node : node.querySelector('img');
    if (img) {
        if (p.image) attr(img, 'src', photoUrl(p.image));
        if (p.alt != null) attr(img, 'alt', p.alt);
        if (p.fit) {
            const old = img.style.objectFit;
            img.style.objectFit = p.fit;
            undo.push(() => {
                img.style.objectFit = old;
            });
        }
    }
    paintDesign(node, p, mode, undo);
    if (
        p.link !== undefined &&
        (!node.matches('button,form.site-search,[data-field-label]') || node.dataset.galleryStep)
    ) {
        const action = p.link?.action && gallery?.label ? p.link.action : null;
        if (node.dataset.galleryStep) {
            const label = p.text ?? node.textContent.trim();
            attr(
                node,
                'aria-label',
                action ? label + ' · ' + (action === 'next' ? '다음' : '이전') + ' 사진' : label,
            );
        }
        const href = p.link?.to && canvasTarget(p.link.to);
        attr(node, 'data-own-click', '');
        if (action) attr(node, 'data-preview-slide', '');
        const target = p.link?.newTab ? '_blank' : '_self';
        if (node.matches('a')) {
            attr(node, 'href', href ?? null);
            attr(node, 'target', target);
            attr(node, 'rel', target === '_blank' ? 'noopener noreferrer' : null);
        }
        if (href || action) {
            attr(node, 'tabindex', '0');
            attr(node, 'role', action ? 'button' : 'link');
            css.cursor = 'pointer';
        }
        function go(e) {
            if (
                e.type === 'keydown' &&
                (e.target !== node ||
                    node.matches('button') ||
                    !(e.key === 'Enter' || (action && e.key === ' ')))
            )
                return;
            const control = e.target.closest('button, a, input, textarea, [data-own-click]');
            if (control && control !== node && node.contains(control)) return;
            e.preventDefault();
            e.stopPropagation();
            if (node.closest('[inert]')) return;
            if (action) return gallery.run(action);
            if (!href) return;
            if (target === '_blank' || e.ctrlKey || e.metaKey)
                window.open(href, '_blank', 'noopener,noreferrer');
            else window.location.assign(href);
        }
        for (const event of ['click', 'keydown']) {
            node.addEventListener(event, go);
            undo.push(() => node.removeEventListener(event, go));
        }
    }
}

// 영역 변화나 본문 로딩이 끝나면 원래 요소를 다시 측정한다. 편집·미리보기·읽기에서 같은 변경분을 사용한다.
export default function useRegionParts(
    root,
    source,
    editing,
    parts,
    inspect,
    gallery,
    boxes,
    preview = false,
) {
    const [bases, setBases] = useState([]);
    useLayoutEffect(() => {
        if (!root || (!editing && !parts && !boxes?.some((b) => b.rules))) return;
        const clicked = new Map();
        const native = root.querySelector(':scope > .region-native');
        if (!native) return;
        let undo = [];
        function clear() {
            for (const reset of undo.reverse()) reset();
            undo = [];
        }
        function draw() {
            observer.disconnect();
            clear();
            const targets = elements(native, source);
            const next = editing ? measure(native, targets) : [];
            const changes = [...targets].filter(
                ([key]) => (parts && Object.hasOwn(parts, key)) || inspect?.part === key,
            );
            for (const [key, node] of changes)
                paint(
                    node,
                    inspect?.writing && inspect.part === key && !parts?.[key]?.text
                        ? { ...parts?.[key], text: undefined }
                        : parts?.[key] || {},
                    undo,
                    editing ? (inspect?.part === key ? inspect.mode : 'base') : undefined,
                    gallery,
                );
            if (editing) {
                // 편집 중에는 글자 자리만 유지하고 원본을 겹쳐 그리지 않는다.
                const writing = inspect?.writing && targets.get(inspect.part);
                if (writing) writing.style.visibility = 'hidden';
                if (changes.length) reflow(root, targets, next);
                setBases((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
            }
            for (const [key, node] of changes) {
                const p = parts?.[key] || {};
                if (p.dx || p.dy || p.sx || p.sy || p.rotation) transform(node, p, root);
            }
            if (!editing) {
                const entries = Array.from(targets, ([key, node]) => [
                    'p-' + key,
                    node,
                    parts?.[key],
                ]);
                const frame = root.querySelector(':scope > .region-art.on-page > .canvas-frame');
                undo.push(
                    bindObjectEvents(
                        [...entries, ...canvasEntries(frame, boxes)],
                        clicked,
                        preview,
                    ),
                );
            }
            observer.observe(native, {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: ['data-piece', 'src'],
            });
        }
        const observer = new MutationObserver(draw);
        const resize = new ResizeObserver(draw);
        resize.observe(root);
        draw();
        return () => {
            resize.disconnect();
            observer.disconnect();
            clear();
        };
    }, [root, source, editing, parts, inspect, gallery, boxes, preview]);
    return bases;
}
