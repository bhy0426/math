import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    regionScale,
    maxSectionHeight,
    maxRegionTop,
    minRegionWidth,
} from '../../../../shared/region-layout.mjs';
import { dragFree, percent } from './free-position.mjs';

export function freeStyle(pos) {
    return {
        left: percent(pos.x) + '%',
        top: pos.y,
        width: percent(pos.width) + '%',
        height: pos.height,
    };
}
const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));
function startDrag(event, origin, pos, study) {
    const plane = origin.getBoundingClientRect();
    const rect = event.currentTarget.getBoundingClientRect();
    const unit = regionScale / plane.width;
    const width = clamp(rect.width * unit, minRegionWidth({ wide: true }), regionScale);
    const height = clamp(rect.height, 48, maxSectionHeight);
    const edge = event.target.dataset.edge;
    const position = {
        wide: true,
        width,
        x: clamp((rect.left - plane.left) * unit, 0, regionScale - width),
        y: clamp(rect.top - plane.top, 0, maxRegionTop),
    };
    return {
        item: { position, fixed: true, height },
        height,
        pageWidth: plane.width,
        element: event.currentTarget.parentElement,
        rect,
        plane,
        edge,
        resize: !!edge,
        box: { minY: 0, bottom: Infinity },
        id: event.pointerId,
        x: event.pageX,
        y: event.pageY,
        rail: study ? { side: pos.side ?? pos.slot, rail: pos.rail ?? pos.width } : {},
    };
}
function moved(start, event) {
    const dx = event.pageX - start.x,
        dy = event.pageY - start.y;
    if (Math.hypot(dx, dy) < 3) return null;
    const {
        position: { x, y, width },
        height,
    } = dragFree(start, dx, dy);
    return { slot: 'free', x, y, width, height, ...start.rail };
}

// 포인터를 놓기 전에는 원래 슬롯과 실제 페이지의 레이아웃을 그대로 둔다.
export default function GlobalPosition({ workspace: w, id, name, pos }) {
    const start = useRef(null);
    const [preview, show] = useState(null);
    // 캔버스의 원본 객체를 따라 움직이게 하되 드래그를 마칠 때만 문서에 기록한다.
    useLayoutEffect(() => {
        if (!preview || !start.current) return;
        const { element, rect, plane } = start.current;
        const x = plane.left + (plane.width * preview.x) / regionScale - rect.left;
        const y = plane.top + preview.y - rect.top;
        const style = element.style;
        style.transformOrigin = '0 0';
        style.transform =
            'translate(' +
            x +
            'px,' +
            y +
            'px) scale(' +
            (plane.width * preview.width) / regionScale / rect.width +
            ',' +
            preview.height / rect.height +
            ')';
        return () => {
            style.removeProperty('transform');
            style.removeProperty('transform-origin');
        };
    }, [preview]);
    if (!w?.interactive) return null;
    const active = w.selected === id;
    function begin(e) {
        if (!e.isPrimary || e.button !== 0 || !w.plane.current) return;
        e.stopPropagation();
        w.select(id);
        start.current = startDrag(e, w.plane.current, pos, id === 'study');
        e.currentTarget.setPointerCapture(e.pointerId);
    }
    function end() {
        start.current = null;
        show(null);
    }
    return (
        <div
            className="global-grip"
            role="button"
            tabIndex={0}
            aria-label={name + ' 배치'}
            aria-pressed={active}
            data-shared-id={id}
            onContextMenu={(e) => {
                w.select(id);
                w.menu.open(e);
            }}
            onPointerDown={begin}
            onPointerMove={(e) => {
                if (start.current?.id === e.pointerId) show(moved(start.current, e));
            }}
            onPointerUp={(e) => {
                if (start.current?.id !== e.pointerId) return;
                const next = moved(start.current, e);
                end();
                if (next) w.place(id, next);
            }}
            onPointerCancel={end}
            onLostPointerCapture={end}
            onDoubleClick={() => w.edit(id)}
            onKeyDown={(e) => {
                if (e.key === 'Enter') {
                    w.select(id);
                    w.edit(id);
                }
            }}
        >
            <span>{name}</span>
            {['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'].map((edge) => (
                <i key={edge} data-edge={edge} style={{ cursor: edge + '-resize' }} />
            ))}
            {preview &&
                createPortal(
                    <div className="global-outline" style={freeStyle(preview)}>
                        <span>
                            {name} ·{' '}
                            {Math.round((preview.width * start.current.pageWidth) / regionScale)} ×{' '}
                            {preview.height}
                        </span>
                    </div>,
                    w.plane.current,
                )}
        </div>
    );
}
