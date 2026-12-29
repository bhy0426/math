import { useLayoutConfig } from './useLayoutState';
import { zoneBox, bandItem, commonShift, movementLimits } from './zones.mjs';
import { createPortal } from 'react-dom';
import { dragFree, regionStyle, place, alignmentTargets, alignRegion } from './free-position.mjs';
import { useRef, useState } from 'react';
import {
    regionScale,
    minSectionWidth,
    maxSectionHeight,
} from '../../../../shared/region-layout.mjs';
import RatioSettings from './RatioSettings';
import { useRegionActions } from './RegionMenu';
import { useRegionInteraction } from './RegionInteraction';
import { AdminEditButton } from '../components';
import { CanvasFit } from '../canvas-editor/CanvasView';
import { shifted, removeRegion, moveRegion, nextRegionId, regionSize } from './regions.mjs';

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
function resizeEdges(pos) {
    if (!pos) return ['se'];
    if (pos.lockSize) return [];
    return pos.lockMove ? ['e', 's', 'se'] : edges;
}

// 영역의 본문과 테두리는 같은 드래그 상태를 공유한다. 버튼과 내부 편집 도구는 제외한다.
export function LayoutRegion({
    layout,
    page,
    index,
    update,
    edit,
    selected,
    select,
    opened,
    children,
    group,
    offset,
    showShift,
    sections,
    animate,
}) {
    const item = layout[index];
    const { regionName } = useLayoutConfig();
    const { label } = useRegionActions([item]);
    const Tag = item.tag ?? 'div';
    const name = regionName(item);
    const reaction = useRegionInteraction(animate ? item.interaction : undefined, name);

    const [settings, setSettings] = useState(false);
    const [moving, setMoving] = useState(null);
    const drag = useRef(null);
    const pointerFocus = useRef(false);
    const current = moving?.item ?? shifted(item, offset?.[item.id]);
    const sizing = current.ratio ? 'ratio' : current.fixed ? 'fixed' : undefined;
    const pos = item.position;
    const box = pos && page ? zoneBox(page, pos) : null;
    const lockedGroup = group?.some((r) => r.position?.lockMove);
    function moveGroup(delta) {
        update(layout.map((r) => (group.includes(r) ? shifted(r, delta[r.id]) : r)));
    }
    function move(target) {
        update(moveRegion(layout, index, target));
    }
    function change(next) {
        update(layout.map((value, i) => (i === index ? next : value)));
    }
    function nudge(event) {
        if (event.target !== event.currentTarget || !selected) return;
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
            if (!box || pos.lockMove || lockedGroup) return;
            const grid = event.currentTarget.closest('.home-grid');
            const dx = dir[0] * step,
                dy = dir[1] * step;
            if (group?.length > 1) {
                moveGroup(commonShift(movementLimits(grid, page, group), dx, dy));
                return;
            }
            change(
                dragFree(
                    { item, pageWidth: box.width, box, height: event.currentTarget.offsetHeight },
                    dx,
                    dy,
                ),
            );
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
        event.preventDefault();
        // 포인터 선택은 여기서만 처리한다. focus의 키보드 선택과 중복되면 Ctrl 토글이 취소된다.
        pointerFocus.current = true;
        node.focus({ preventScroll: true });
        pointerFocus.current = false;
        if (event.ctrlKey || event.metaKey) {
            select(item.id, true);
            return;
        }
        if (!selected || edge) select(item.id);
        if (item.position && window.innerWidth <= 980) return;
        if (
            pos &&
            (!box ||
                (edge
                    ? pos.lockSize || (pos.lockMove && /[wn]/.test(edge))
                    : pos.lockMove || (selected && lockedGroup)))
        )
            return;
        const grid = node.parentElement;
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        node.setPointerCapture(event.pointerId);
        drag.current = {
            id: event.pointerId,
            x: event.pageX,
            y: event.pageY,
            box,
            pageWidth: box?.width ?? grid.clientWidth,
            limits: !edge && group?.length > 1 && box ? movementLimits(grid, page, group) : null,
            item,
            node,
            step: (grid.clientWidth + gap) / 12,
            height: node.querySelector('.region-body').offsetHeight,
            targets:
                box && pos.guides !== false
                    ? alignmentTargets(grid, node, !edge ? group : undefined, box)
                    : null,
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
            if (start.limits) {
                const { x, y } = aligned.item.position;
                const base = start.item.position;
                const delta = commonShift(
                    start.limits,
                    ((x - base.x) * start.pageWidth) / regionScale,
                    y - base.y,
                );
                start.delta = delta;
                showShift(delta);
                aligned.item = shifted(start.item, delta[start.item.id]);
                if (aligned.item.position.x !== x) aligned.x = undefined;
                if (aligned.item.position.y !== y) aligned.y = undefined;
            }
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
        if (start.delta) showShift(null);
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
        if (start.delta) moveGroup(start.delta);
        else if (start.next) change(start.next);
        else if (start.target) {
            move(layout.findIndex((entry) => entry.id === start.target.dataset.region));
        }
    }
    const pointer = {
        tabIndex: 0,
        onFocus: (event) => {
            if (!pointerFocus.current && event.target === event.currentTarget && !selected)
                select(item.id);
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
        <Tag
            id={item.id}
            data-scroll={animate ? item.scroll : undefined}
            data-effect={animate ? item.effect : undefined}
            data-region={item.id}
            data-zone={pos?.zone}
            data-band={bandItem(pos) ? pos.zone : undefined}
            data-overlap={current.position?.overlap ? '' : undefined}
            data-locked={pos?.lockMove ? '' : undefined}
            data-source={item.source ?? item.id}
            data-sizing={sizing}
            aria-label={edit || Tag !== 'div' ? name : undefined}
            data-selected={selected ? '' : undefined}
            data-moving={moving ? '' : undefined}
            className={'home-region' + (edit ? ' edit-region' : '') + (opened ? ' opened' : '')}
            style={{
                ...regionStyle(current, index, page),
                '--pin-gap': (item.gap ?? 0) + 'px',
                '--entry-time': (item.duration ?? 500) + 'ms',
                ...reaction.style,
            }}
            {...(edit ? pointer : reaction.events)}
        >
            {moving &&
                drag.current &&
                createPortal(
                    <>
                        {moving.x != null && (
                            <i
                                aria-hidden="true"
                                className="region-guide vertical"
                                style={{ left: moving.x + box.left }}
                            />
                        )}
                        {moving.y != null && (
                            <i
                                aria-hidden="true"
                                className="region-guide horizontal"
                                style={{ top: moving.y + box.top }}
                            />
                        )}
                    </>,
                    drag.current.node.parentElement,
                )}
            {edit && (
                <>
                    <div className="region-tools">
                        <strong title={name}>{name}</strong>
                        {!item.position && (
                            <>
                                <button
                                    type="button"
                                    aria-label={name + ' 앞으로'}
                                    disabled={!index}
                                    onClick={() => move(index - 1)}
                                >
                                    앞으로
                                </button>
                                <button
                                    type="button"
                                    aria-label={name + ' 뒤로'}
                                    disabled={index === layout.length - 1}
                                    onClick={() => move(index + 1)}
                                >
                                    뒤로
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
                        {label && (
                            <AdminEditButton
                                onClick={edit}
                                aria-label={label.startsWith(name) ? label : name + ' ' + label}
                            >
                                {label}
                            </AdminEditButton>
                        )}
                    </div>
                    {settings && !item.position && (
                        <RegionSettings
                            sections={sections}
                            layout={layout}
                            index={index}
                            update={update}
                            change={change}
                        />
                    )}
                    {resizeEdges(pos).map((edge) => (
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
            <CanvasFit.Provider value={sizing && !opened ? 'contain' : 'width'}>
                {children}
            </CanvasFit.Provider>
            {reaction.control}
        </Tag>
    );
}

export function RegionSettings({ layout, index, update, change, children, sections, box }) {
    const item = layout[index];
    const { regionName, copyRegion } = useLayoutConfig();
    const allowed = useRegionActions([item]);
    const name = regionName(item);
    function duplicate() {
        const id = nextRegionId(layout);
        if (!id) return;
        const next = [...layout];
        const copy = copyRegion(item, id, sections);
        next.splice(
            index + 1,
            0,
            item.position ? place(copy, { y: item.position.y + 32 }, box, item.height) : copy,
        );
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
            {!item.position?.lockSize && <RatioSettings item={item} change={change} box={box} />}
            <button
                type="button"
                disabled={item.position?.lockMove || item.position?.lockSize}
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
                <button
                    type="button"
                    disabled={!allowed.duplicate || !nextRegionId(layout)}
                    onClick={duplicate}
                >
                    복제
                </button>
                <button
                    type="button"
                    disabled={!allowed.delete}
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
