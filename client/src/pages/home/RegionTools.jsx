import { dragFree, place } from './free-position.mjs';
import { useRef, useState } from 'react';
import {
    regionScale,
    minSectionWidth,
    maxSectionHeight,
} from '../../../../shared/home-sections.mjs';
import { AdminEditButton } from '../../shared/components';
import { moveRegion, nextRegionId, regionName, regionSize } from './regions.mjs';

const frames = { '': '기본', line: '가는 선', paper: '종이', accent: '강조선' };

export function FrameOptions({ item, change }) {
    return (
        <details className="region-frames">
            <summary>영역 프레임 · {frames[item.frame ?? '']}</summary>
            <div>
                {Object.entries(frames).map(([key, label]) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={(item.frame ?? '') === key}
                        onClick={() => {
                            const next = { ...item };
                            if (key) next.frame = key;
                            else delete next.frame;
                            change(next);
                        }}
                    >
                        <i data-frame={key} aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </div>
        </details>
    );
}

// 손잡이만 포인터를 잡는다. 본문 글 선택과 캔버스 내부 객체 이동에는 개입하지 않는다.
export function RegionTools({ layout, index, update, edit }) {
    const item = layout[index];
    const name = regionName(item.id);
    const [settings, setSettings] = useState(false);
    const drag = useRef(null);
    function move(target) {
        update(moveRegion(layout, index, target));
    }
    function change(next) {
        update(layout.map((value, i) => (i === index ? next : value)));
    }
    function nudge(event) {
        if (item.position) {
            const dir = {
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
            }[event.key];
            if (!dir) return;
            event.preventDefault();
            const step = event.shiftKey ? 10 : 1;
            const pageWidth = event.currentTarget.closest('.home-grid').clientWidth;
            change(dragFree({ item, pageWidth }, dir[0] * step, dir[1] * step));
            return;
        }
        if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        move(index + (event.key === 'ArrowUp' ? -1 : 1));
    }
    function begin(event) {
        if (event.button !== 0 || !event.isPrimary) return;
        const handle = event.currentTarget;
        const node = handle.closest('[data-region]');
        const grid = node.parentElement;
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        handle.setPointerCapture(event.pointerId);
        drag.current = {
            id: event.pointerId,
            x: event.pageX,
            y: event.pageY,
            pageWidth: grid.clientWidth,
            item,
            node,
            step: (grid.clientWidth + gap) / 12,
            height: node.querySelector('.region-body').offsetHeight,
            resize: handle.classList.contains('region-resize'),
        };
    }
    function track(event) {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        if (start.item.position) {
            change(dragFree(start, event.pageX - start.x, event.pageY - start.y));
            return;
        }
        if (start.resize) {
            const dx = event.pageX - start.x;
            const dy = event.pageY - start.y;
            const width =
                window.innerWidth > 980 ? start.item.width + dx / start.step : start.item.width;
            const height = Math.abs(dy) < 4 ? start.item.height : start.height + dy;
            change({ ...item, ...regionSize(width, height) });
            return;
        }
        const target = document
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest('[data-region]');
        start.target?.removeAttribute('data-drop');
        start.target = null;
        if (!target || target === start.node || target.parentElement !== start.node.parentElement)
            return;
        start.target = target;
        target.dataset.drop = 'here';
    }
    function finish(event) {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        drag.current = null;
        start.target?.removeAttribute('data-drop');
        if (
            !start.item.position &&
            start.resize &&
            event.type === 'pointerup' &&
            Math.abs(event.pageX - start.x) < 4 &&
            Math.abs(event.pageY - start.y) < 4
        ) {
            setSettings(true);
            return;
        }
        if (event.type !== 'pointerup') {
            if (start.resize || start.item.position) change(start.item);
        } else if (start.target) {
            move(layout.findIndex((entry) => entry.id === start.target.dataset.region));
        }
    }
    const pointer = {
        onPointerDown: begin,
        onPointerMove: track,
        onPointerUp: finish,
        onPointerCancel: finish,
        onLostPointerCapture: finish,
    };
    return (
        <>
            <div className="region-tools">
                <button
                    type="button"
                    {...pointer}
                    className="region-grip"
                    title={
                        item.position
                            ? '끌어서 위치 이동 · 방향키로 미세 조정'
                            : '이 손잡이를 다른 영역으로 끌어 이동'
                    }
                    aria-label={name + ' 이동'}
                    onKeyDown={nudge}
                >
                    ⠿
                </button>
                <strong>{name}</strong>
                {!item.position && (
                    <>
                        <button
                            type="button"
                            aria-label={name + ' 앞으로'}
                            disabled={!index}
                            onClick={() => move(index - 1)}
                        >
                            ↑
                        </button>
                        <button
                            type="button"
                            aria-label={name + ' 뒤로'}
                            disabled={index === layout.length - 1}
                            onClick={() => move(index + 1)}
                        >
                            ↓
                        </button>
                        <button
                            type="button"
                            aria-expanded={settings}
                            onClick={() => setSettings(!settings)}
                        >
                            배치
                        </button>
                    </>
                )}
                <AdminEditButton onClick={edit} aria-label={name + ' 객체 편집'}>
                    객체 편집
                </AdminEditButton>
            </div>
            {settings && !item.position && (
                <RegionSettings layout={layout} index={index} update={update} change={change} />
            )}
            <button
                type="button"
                className="region-resize"
                {...pointer}
                aria-label={name + ' 크기 조절'}
                title={item.position ? '끌어서 크기 조절' : '끌어서 크기 조절 · 클릭하면 배치 설정'}
                onClick={(event) => {
                    if (!item.position && event.detail === 0) setSettings(true);
                }}
            />
        </>
    );
}

export function RegionSettings({ layout, index, update, change, children }) {
    const item = layout[index];
    const name = regionName(item.id);
    function duplicate() {
        const id = nextRegionId(layout);
        if (!id) return;
        const next = [...layout];
        const copy = { ...item, id };
        next.splice(index + 1, 0, item.position ? place(copy, { y: item.position.y + 32 }) : copy);
        update(next);
    }
    return (
        <div className="region-settings">
            {children}
            {!item.position && (
                <label>
                    너비
                    <select
                        value={item.width}
                        onChange={(event) => change({ ...item, width: Number(event.target.value) })}
                    >
                        {Array.from(
                            { length: 13 - minSectionWidth },
                            (_, i) => i + minSectionWidth,
                        ).map((n) => (
                            <option key={n} value={n}>
                                {n} / 12칸
                            </option>
                        ))}
                    </select>
                </label>
            )}
            <label>
                최소 높이
                <input
                    type="number"
                    min="0"
                    max={maxSectionHeight}
                    value={item.height || ''}
                    placeholder="자동"
                    onChange={(event) =>
                        change({
                            ...item,
                            ...regionSize(item.width, Number(event.target.value)),
                        })
                    }
                />{' '}
                px
            </label>
            <button
                type="button"
                onClick={() =>
                    change(
                        item.position
                            ? { ...place(item, { width: regionScale }), height: 0 }
                            : { ...item, height: 0, width: 12 },
                    )
                }
            >
                전체 폭 · 자동 높이
            </button>
            {item.boxes && (
                <>
                    <button type="button" disabled={!nextRegionId(layout)} onClick={duplicate}>
                        복제
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            if (window.confirm(name + '을 지울까요? 배치를 저장해야 반영됩니다.'))
                                update(layout.filter((entry) => entry !== item));
                        }}
                    >
                        삭제
                    </button>
                </>
            )}
            <FrameOptions item={item} change={change} />
        </div>
    );
}
