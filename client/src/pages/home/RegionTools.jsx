import { useRef, useState } from 'react';
import { minSectionWidth, maxSectionHeight } from '../../../../shared/home-sections.mjs';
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
    function begin(event) {
        if (event.button !== 0 || !event.isPrimary) return;
        const handle = event.currentTarget;
        const node = handle.closest('[data-region]');
        const grid = node.parentElement;
        const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
        handle.setPointerCapture(event.pointerId);
        drag.current = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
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
        if (start.resize) {
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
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
            start.resize &&
            event.type === 'pointerup' &&
            Math.abs(event.clientX - start.x) < 4 &&
            Math.abs(event.clientY - start.y) < 4
        ) {
            setSettings(true);
            return;
        }
        if (event.type !== 'pointerup') {
            if (start.resize) change(start.item);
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
    function duplicate() {
        const id = nextRegionId(layout);
        if (!id) return;
        const next = [...layout];
        next.splice(index + 1, 0, { ...item, id });
        update(next);
    }
    return (
        <>
            <div className="region-tools">
                <button
                    type="button"
                    {...pointer}
                    className="region-grip"
                    title="이 손잡이를 다른 영역으로 끌어 이동"
                    aria-label={name + ' 이동'}
                    onKeyDown={(event) => {
                        if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
                        event.preventDefault();
                        move(index + (event.key === 'ArrowUp' ? -1 : 1));
                    }}
                >
                    ⠿
                </button>
                <strong>{name}</strong>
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
                <AdminEditButton onClick={edit} aria-label={name + ' 객체 편집'}>
                    객체 편집
                </AdminEditButton>
            </div>
            {settings && (
                <div className="region-settings">
                    <label>
                        너비
                        <select
                            value={item.width}
                            onChange={(event) =>
                                change({ ...item, width: Number(event.target.value) })
                            }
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
                    <button type="button" onClick={() => change({ ...item, height: 0, width: 12 })}>
                        전체 폭 · 자동 높이
                    </button>
                    {item.boxes && (
                        <>
                            <button
                                type="button"
                                disabled={!nextRegionId(layout)}
                                onClick={duplicate}
                            >
                                복제
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (
                                        window.confirm(
                                            name + '을 지울까요? 배치를 저장해야 반영됩니다.',
                                        )
                                    )
                                        update(layout.filter((entry) => entry !== item));
                                }}
                            >
                                삭제
                            </button>
                        </>
                    )}
                    <FrameOptions item={item} change={change} />
                </div>
            )}
            <button
                type="button"
                className="region-resize"
                {...pointer}
                aria-label={name + ' 크기 조절'}
                title="끌어서 크기 조절 · 클릭하면 배치 설정"
                onClick={(event) => {
                    if (event.detail === 0) setSettings(true);
                }}
            />
        </>
    );
}
