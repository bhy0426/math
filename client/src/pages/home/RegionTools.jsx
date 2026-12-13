import { createPortal } from 'react-dom';
import { dragFree, regionStyle, place, alignmentTargets, alignRegion } from './free-position.mjs';
import { useRef, useState } from 'react';
import {
    regionScale,
    minSectionWidth,
    maxSectionHeight,
} from '../../../../shared/home-sections.mjs';
import RatioSettings from './RatioSettings';
import { AdminEditButton } from '../../shared/components';
import {
    copyRegion,
    removeRegion,
    moveRegion,
    nextRegionId,
    regionName,
    regionSize,
} from './regions.mjs';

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

const edges = ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'];

// 영역의 본문과 테두리는 같은 드래그 상태를 공유한다. 버튼과 내부 편집 도구는 제외한다.
export function HomeRegion({ layout, index, update, edit, selected, select, opened, children }) {
    const item = layout[index];
    const name = regionName(item.id, item.source);

    const [settings, setSettings] = useState(false);
    const [moving, setMoving] = useState(null);
    const drag = useRef(null);
    const current = moving?.item ?? item;
    function move(target) {
        update(moveRegion(layout, index, target));
    }
    function change(next) {
        update(layout.map((value, i) => (i === index ? next : value)));
    }
    function nudge(event) {
        if (event.target !== event.currentTarget) return;
        if (item.position) {
            const dir = {
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
            }[event.key];
            if (!dir || window.innerWidth <= 980) return;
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
        const node = event.currentTarget;
        const edge = event.target.closest('[data-edge]')?.dataset.edge;
        if (!edge && event.target.closest('.region-settings, .region-tools button')) return;
        select(item.id);
        if (item.position && window.innerWidth <= 980) return;
        event.preventDefault();
        node.focus({ preventScroll: true });
        const grid = node.parentElement;
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        node.setPointerCapture(event.pointerId);
        drag.current = {
            id: event.pointerId,
            x: event.pageX,
            y: event.pageY,
            pageWidth: grid.clientWidth,
            item,
            node,
            step: (grid.clientWidth + gap) / 12,
            height: node.querySelector('.region-body').offsetHeight,
            targets: item.position && !edge ? alignmentTargets(grid, node) : null,
            resize: !!edge,
            edge,
        };
    }
    function track(event) {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        if (start.item.position) {
            const dx = event.pageX - start.x;
            const dy = event.pageY - start.y;
            if (!start.next && Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;
            const aligned = alignRegion(start, dx, dy, event.altKey);
            start.next = aligned.item;
            setMoving(aligned);
            return;
        }
        if (start.resize) {
            const dx = event.pageX - start.x;
            const dy = event.pageY - start.y;
            const width =
                window.innerWidth > 980 ? start.item.width + dx / start.step : start.item.width;
            const height =
                start.item.ratio || Math.abs(dy) < 4
                    ? start.item.height
                    : Math.max(48, start.height + dy);
            start.next = { ...item, ...regionSize(width, height) };
            setMoving({ item: start.next });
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
        setMoving(null);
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
        if (event.type !== 'pointerup') return;
        if (start.next) change(start.next);
        else if (start.target) {
            move(layout.findIndex((entry) => entry.id === start.target.dataset.region));
        }
    }
    const pointer = {
        tabIndex: 0,
        onFocus: (event) => {
            if (event.target === event.currentTarget) select(item.id);
        },
        onKeyDown: nudge,
        onDragStart: (event) => event.preventDefault(),
        onPointerDown: begin,
        onPointerMove: track,
        onPointerUp: finish,
        onPointerCancel: finish,
        onLostPointerCapture: finish,
    };
    return (
        <div
            id={item.id}
            data-region={item.id}
            data-source={item.source ?? item.id}
            data-sizing={current.ratio ? 'ratio' : current.fixed ? 'fixed' : undefined}
            aria-label={edit ? name : undefined}
            data-selected={selected ? '' : undefined}
            data-moving={moving ? '' : undefined}
            className={'home-region' + (edit ? ' edit-region' : '') + (opened ? ' opened' : '')}
            style={regionStyle(current, index)}
            {...(edit ? pointer : {})}
        >
            {moving &&
                drag.current &&
                createPortal(
                    <>
                        {moving.x != null && (
                            <i
                                aria-hidden="true"
                                className="region-guide vertical"
                                style={{ left: moving.x }}
                            />
                        )}
                        {moving.y != null && (
                            <i
                                aria-hidden="true"
                                className="region-guide horizontal"
                                style={{ top: moving.y }}
                            />
                        )}
                    </>,
                    drag.current.node.parentElement,
                )}
            {edit && (
                <>
                    <div className="region-tools">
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
                        <RegionSettings
                            layout={layout}
                            index={index}
                            update={update}
                            change={change}
                        />
                    )}
                    {(item.position ? edges : ['se']).map((edge) => (
                        <span
                            key={edge}
                            aria-hidden="true"
                            data-edge={edge}
                            className="region-resize"
                            style={{ cursor: edge + '-resize' }}
                        />
                    ))}
                </>
            )}
            {children}
        </div>
    );
}

export function RegionSettings({ layout, index, update, change, children }) {
    const item = layout[index];
    const name = regionName(item.id, item.source);
    function duplicate() {
        const id = nextRegionId(layout);
        if (!id) return;
        const next = [...layout];
        const copy = copyRegion(item, id);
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
            {!item.position && !item.ratio && (
                <label>
                    {item.fixed ? '높이' : '최소 높이'}
                    <input
                        type="number"
                        min="0"
                        max={maxSectionHeight}
                        value={item.height || ''}
                        placeholder="자동"
                        onChange={(event) =>
                            change({
                                ...item,
                                fixed: Boolean(item.fixed && Number(event.target.value)),
                                ...regionSize(item.width, Number(event.target.value)),
                            })
                        }
                    />{' '}
                    px
                </label>
            )}
            <RatioSettings item={item} change={change} />
            <button
                type="button"
                onClick={() => {
                    const { fixed, ratio, ...reset } = item;
                    reset.height = 0;
                    reset.width = 12;
                    change(item.position ? place(reset, { width: regionScale }) : reset);
                }}
            >
                전체 폭 · 자동 높이
            </button>
            <>
                <button type="button" disabled={!nextRegionId(layout)} onClick={duplicate}>
                    복제
                </button>
                <button
                    type="button"
                    onClick={() => {
                        if (window.confirm(name + '을 지울까요? 배치를 저장해야 반영됩니다.'))
                            update(removeRegion(layout, item));
                    }}
                >
                    삭제
                </button>
            </>
            <FrameOptions item={item} change={change} />
        </div>
    );
}
