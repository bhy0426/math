import { applyVisibility } from '../../../../shared/object-rules.mjs';

// 네이티브 요소와 추가 상자 모두 같은 이벤트 경로를 쓴다. 편집 중에는 연결하지 않는다.
export function canvasEntries(frame, boxes = []) {
    if (!frame) return [];
    const selector = ':scope > .canvas-surface > .canvas-box';
    const behind = frame
        .closest('.region-body')
        ?.querySelector(':scope > .canvas-underlay > .canvas-frame');
    const nodes = [...frame.querySelectorAll(selector)];
    if (frame.parentElement.matches('.region-art.on-page') && behind)
        nodes.push(...behind.querySelectorAll(selector));
    return nodes.map((node) => {
        const item = boxes[Number(node.dataset.index)];
        return [item?.objectId, node, item];
    });
}
export function bindObjectEvents(entries, clicked = new Map(), preview = false) {
    const byId = new Map(
        entries
            .filter(
                ([id, node, box]) =>
                    id &&
                    node &&
                    box?.kind !== 'button' &&
                    !node.matches('button:not([data-slide-action]),form,[data-field-label]'),
            )
            .map((entry) => [entry[0], entry]),
    );
    const cleanup = [],
        initial = new Map(),
        active = new Map();
    const listen = (node, type, fn) => {
        node.addEventListener(type, fn, true);
        cleanup.push(() => node.removeEventListener(type, fn, true));
    };
    const mark = (node, key, value) => {
        const old = node.getAttribute(key);
        node.setAttribute(key, value);
        cleanup.push(() =>
            old === null ? node.removeAttribute(key) : node.setAttribute(key, old),
        );
    };
    function redraw() {
        for (const [key, visible] of initial) {
            let show = clicked.get(key) ?? visible;
            for (const rules of active.values())
                for (const r of rules) if (r.target === key) show = applyVisibility(show, r.effect);
            byId.get(key)[1].toggleAttribute('data-rule-hidden', !show);
        }
    }
    for (const [, node, object] of entries) {
        const valid = object?.rules?.filter((r) => byId.has(r.target));
        if (!valid?.length) continue;
        const clicks = valid.filter((r) => r.event === 'click'),
            hovers = valid.filter((r) => r.event === 'hover');
        for (const r of valid) {
            const hidden = byId.get(r.target)[2]?.startHidden;
            initial.set(
                r.target,
                hidden === undefined
                    ? (initial.get(r.target) ?? true) && r.effect !== 'show'
                    : !hidden,
            );
        }
        mark(node, 'data-condition-source', '');
        const native = node.matches('a[href],button,summary,select,input,textarea');
        if (!native && !node.hasAttribute('tabindex')) mark(node, 'tabindex', '0');
        if (!native && !node.hasAttribute('role')) mark(node, 'role', 'button');
        let touch = false,
            timer;
        function hover(inside) {
            clearTimeout(timer);
            if (inside) active.set(node, hovers);
            else active.delete(node);
            redraw();
        }
        function leave() {
            clearTimeout(timer);
            timer = setTimeout(() => hover(false), 120);
        }
        if (hovers.length) {
            listen(node, 'pointerenter', (e) => {
                touch = e.pointerType === 'touch';
                if (!touch) hover(true);
            });
            listen(node, 'pointerleave', () => {
                if (!touch) leave();
            });
            listen(node, 'focusin', () => {
                if (!touch && node.matches(':focus-visible')) hover(true);
            });
            listen(node, 'focusout', leave);
            for (const r of hovers) {
                const target = byId.get(r.target)[1];
                const hold = () => {
                    if (active.has(node)) clearTimeout(timer);
                };
                listen(target, 'pointerenter', hold);
                listen(target, 'focusin', hold);
                listen(target, 'focusout', leave);
                listen(target, 'pointerleave', () => {
                    if (!touch) leave();
                });
            }
            cleanup.push(() => clearTimeout(timer));
        }
        function run() {
            if (touch && hovers.length && !clicks.length) hover(!active.has(node));
            for (const r of clicks)
                clicked.set(
                    r.target,
                    applyVisibility(clicked.get(r.target) ?? initial.get(r.target), r.effect),
                );
            redraw();
        }
        listen(node, 'click', (e) => {
            if (
                preview &&
                !node.hasAttribute('data-slide-action') &&
                !node.hasAttribute('data-gallery-step')
            ) {
                e.preventDefault();
                e.stopImmediatePropagation();
            }
            run();
        });
        listen(node, 'keydown', (e) => {
            if (e.key === 'Escape') {
                hover(false);
                return;
            }
            if (!native && e.target === node && !e.repeat && ['Enter', ' '].includes(e.key)) {
                e.preventDefault();
                node.click();
            }
        });
    }
    redraw();
    return () => {
        for (const key of initial.keys()) byId.get(key)[1].removeAttribute('data-rule-hidden');
        for (const dispose of cleanup.reverse()) dispose();
    };
}
