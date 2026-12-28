import { useLayoutConfig } from './useLayoutState';
import { useLayoutEffect, useRef, useState } from 'react';
import { maxRegionTop, maxSectionHeight } from '../../../../shared/region-layout.mjs';
import { bandHeight, measurePage } from './zones.mjs';
import { sitePart, rulerBounds, regionInsets, withMargins } from './margins.mjs';
import './margin-ruler.css';

const targets = {
    body: '본문',
    header: '헤더',
    footer: '푸터',
    region: '선택 영역',
    height: '구역 높이',
};
const labels = { left: '왼쪽', right: '오른쪽' };

function Measure({ label, value, min = 0, max, change, ariaLabel = label, manualMin = 0 }) {
    return (
        <label>
            {label}
            <input
                key={value}
                type="number"
                min={min}
                max={max}
                defaultValue={value}
                aria-label={ariaLabel}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') e.currentTarget.value = value;
                    if (['Enter', 'Escape'].includes(e.key)) e.currentTarget.blur();
                }}
                onBlur={({ currentTarget: input }) => {
                    const n = input.valueAsNumber;
                    if (Number.isNaN(n)) input.value = value;
                    else {
                        const next = Math.min(
                            max,
                            Math.max(min, n > 0 ? manualMin : 0, Math.round(n)),
                        );
                        input.value = next;
                        if (next !== value) change(next);
                    }
                }}
            />
            px
        </label>
    );
}

function HeightControls({ layout, margins, measured, slider, apply }) {
    function field(zone) {
        const body = zone === 'body';
        const name = zone + 'Height';
        const label = body ? '본문 최소 높이' : targets[zone] + ' 높이';
        const min = body ? 0 : bandHeight(layout, { [name]: 0 }, zone);
        const max = body ? maxRegionTop : maxSectionHeight;
        const value = body ? margins?.bodyHeight || 0 : bandHeight(layout, margins, zone);
        const initial = body && !value ? Math.min(max, measured) : value;
        // 본문 0은 자동이다. 수동으로 지정할 때는 내용이 늘어날 수 있도록 최솟값만 저장한다.
        function snapshot(n) {
            const height = body && n > 0 ? Math.max(120, n) : Math.max(min, n);
            if (height === value) return null;
            const next = { ...margins };
            if (height) next[name] = height;
            else delete next[name];
            return { layout, margins: Object.keys(next).length ? next : null };
        }
        function change(n) {
            const next = snapshot(n);
            if (next) apply(layout, next.margins);
        }
        return {
            grip: (
                <button
                    type="button"
                    className={'zone-' + zone}
                    aria-label={label + ' 조절'}
                    title={
                        targets[zone] +
                        (zone === 'footer' ? ' 위쪽' : ' 아래쪽') +
                        ' 경계 이동 · 방향키 1px · Shift 10px'
                    }
                    {...slider({
                        value: initial,
                        min,
                        max,
                        vertical: true,
                        direction: zone === 'footer' ? -1 : 1,
                        snapshot,
                    })}
                >
                    {targets[zone]}
                </button>
            ),
            measure: (
                <Measure
                    label={label}
                    manualMin={body ? 120 : 0}
                    value={value}
                    min={min}
                    max={max}
                    change={change}
                />
            ),
            change,
            value,
        };
    }
    const header = field('header');
    const body = field('body');
    const footer = field('footer');
    return (
        <>
            <div className="ruler-zones" role="group" aria-label="구역 경계를 위아래로 드래그">
                {header.grip}
                <span>좌측 사이드</span>
                {body.grip}
                <span>우측 사이드</span>
                {footer.grip}
            </div>
            <div className="ruler-heights">
                <div>
                    {header.measure}
                    {body.measure}
                    {footer.measure}
                    <button type="button" disabled={!body.value} onClick={() => body.change(0)}>
                        본문 자동
                    </button>
                </div>
                <span>
                    위아래로 드래그 · 본문 {body.value ? '실제' : '자동'} {measured}px · 0은 본문
                    자동, 헤더·푸터 끄기
                    {layout.some(
                        (item) =>
                            !item.hidden && ['header', 'footer'].includes(item.position?.zone),
                    ) && ' (영역이 있으면 최소 48px)'}
                </span>
            </div>
        </>
    );
}

export default function MarginRuler({ grid, layout, margins, selected, apply, preview, disabled }) {
    const { regionName } = useLayoutConfig();
    const [scope, setScope] = useState('body');
    const [ruler, setRuler] = useState(null);
    const [bounds, setBounds] = useState(null);
    const [links, setLinks] = useState({});
    const drag = useRef(null);
    const locked = selected?.position?.lockMove || selected?.position?.lockSize;
    const available = !!selected?.position && !locked;
    const target = scope === 'region' && !available ? 'body' : scope;
    const region = target === 'region';
    const heights = target === 'height';
    const key = region ? selected.id : target;
    useLayoutEffect(() => {
        const measure = () => {
            const node = grid.current;
            if (!node) return;
            const bounds = rulerBounds(heights ? 'body' : target, node, margins, selected, layout);
            // 사이드 메뉴가 있어도 눈금의 0은 브라우저 왼쪽 끝과 일치한다.
            if (ruler) bounds.railLeft = -ruler.getBoundingClientRect().left;
            if (heights) bounds.bodyHeight = measurePage(node, layout, margins).body;
            setBounds(bounds);
        };
        measure();
        const observer = new ResizeObserver(measure);
        if (grid.current) observer.observe(grid.current);
        if (ruler) observer.observe(ruler);
        observer.observe(document.documentElement);
        return () => observer.disconnect();
    }, [target, heights, grid, selected, margins, layout, ruler]);

    useLayoutEffect(() => {
        function cancel() {
            if (!drag.current) return;
            drag.current = null;
            preview(null);
        }
        const escape = (e) => {
            if (e.key === 'Escape') cancel();
        };
        window.addEventListener('keydown', escape);
        window.addEventListener('blur', cancel);
        window.addEventListener('resize', cancel);
        return () => {
            cancel();
            window.removeEventListener('keydown', escape);
            window.removeEventListener('blur', cancel);
            window.removeEventListener('resize', cancel);
        };
    }, [preview, key]);

    if (!bounds || bounds.width <= 980) return null;
    const { left, right, span, width, origin } = bounds;
    const linked = left === right && (links[key] ?? !region);
    const minimum = (edge) =>
        linked ? Math.max(bounds.leftMin || 0, bounds.rightMin || 0) : bounds[edge + 'Min'] || 0;
    const limit = (edge) =>
        Math.max(
            0,
            Math.min(
                bounds.max,
                linked
                    ? Math.floor(bounds.available / 2)
                    : bounds.available - (edge === 'left' ? right : left),
            ),
        );
    function nextPair(edge, value) {
        const n = Math.max(minimum(edge), Math.min(limit(edge), Math.round(value)));
        if (linked) return { left: n, right: n };
        // 좁아진 브라우저에서 한쪽만 수정해도 다른 쪽에 저장했던 값은 유지한다.
        const saved = target === 'body' ? margins : margins?.[target];
        return {
            left: saved?.left ?? Math.min(left, bounds.max),
            right: saved?.right ?? Math.min(right, bounds.max),
            [edge]: n,
        };
    }
    function snapshot(pair) {
        if (!region) return { layout, margins: withMargins(margins, target, pair) };
        const item = regionInsets(selected, pair ?? { left: 0, right: 0 }, span);
        return { layout: layout.map((r) => (r.id === item.id ? item : r)), margins };
    }
    function commit(pair) {
        const next = snapshot(pair);
        apply(next.layout, next.margins);
    }
    function link(enabled) {
        setLinks({ ...links, [key]: enabled });
        if (enabled && left !== right) {
            const both = Math.max(
                bounds.leftMin || 0,
                bounds.rightMin || 0,
                Math.min(left, bounds.max, Math.floor(bounds.available / 2)),
            );
            commit({ left: both, right: both });
        }
    }
    // 가로 눈금과 세로 경계 모두 시작 좌표를 기준으로 미리 보고 놓을 때 한 번만 적용한다.
    function slider({ value, min, max, vertical = false, direction, snapshot }) {
        const axis = vertical ? 'clientY' : 'clientX';
        const next = (n) => snapshot(Math.max(min, Math.min(max, n)));
        return {
            role: 'slider',
            'aria-orientation': vertical ? 'vertical' : 'horizontal',
            'aria-valuemin': min,
            'aria-valuemax': Math.max(value, max),
            'aria-valuenow': value,
            'aria-valuetext': value + 'px',
            onKeyDown(event) {
                const step = event.shiftKey ? 10 : 1;
                const positions = {
                    [vertical ? 'ArrowUp' : 'ArrowLeft']: value - direction * step,
                    [vertical ? 'ArrowDown' : 'ArrowRight']: value + direction * step,
                    Home: min,
                    End: max,
                };
                if (!Object.hasOwn(positions, event.key)) return;
                event.preventDefault();
                event.stopPropagation();
                const result = next(positions[event.key]);
                if (result) apply(result.layout, result.margins);
            },
            onPointerDown(event) {
                if (event.button !== 0 || drag.current) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = { id: event.pointerId, start: event[axis], value, next };
            },
            onPointerMove(event) {
                const start = drag.current;
                if (!start || start.id !== event.pointerId) return;
                const step = event.shiftKey ? 10 : 1;
                const diff = direction * (event[axis] - start.start);
                const delta = Math.round(diff / step) * step;
                start.result = delta ? start.next(start.value + delta) : null;
                preview(start.result);
            },
            onPointerUp(event) {
                const start = drag.current;
                if (!start || start.id !== event.pointerId) return;
                drag.current = null;
                preview(null);
                if (start.result) apply(start.result.layout, start.result.margins);
            },
            onLostPointerCapture(event) {
                if (drag.current?.id === event.pointerId) {
                    drag.current = null;
                    preview(null);
                }
            },
        };
    }
    function handle(edge) {
        const direction = edge === 'left' ? 1 : -1;
        const value = bounds[edge];
        const x = origin + (edge === 'left' ? left : span - right);
        const grip = Math.max(12, Math.min(width - 12, x));
        return (
            <button
                type="button"
                key={edge}
                className={'ruler-grip ' + edge}
                aria-label={labels[edge] + ' 여백 조절'}
                title={labels[edge] + ' 경계 이동 · 방향키 1px · Shift 10px'}
                style={{ left: grip, '--offset': x - grip + 'px' }}
                {...slider({
                    value,
                    min: minimum(edge),
                    max: limit(edge),
                    direction,
                    snapshot: (n) => (value === n ? null : snapshot(nextPair(edge, n))),
                })}
            />
        );
    }
    return (
        <fieldset
            ref={setRuler}
            disabled={disabled}
            aria-label="여백 눈금자"
            className="margin-ruler"
            data-moving={drag.current ? 'margin' : undefined}
        >
            <div className={heights ? 'ruler-options height-options' : 'ruler-options'}>
                <div className="ruler-tabs" role="group" aria-label="여백 대상">
                    {Object.entries(targets).map(([name, label]) => (
                        <button
                            type="button"
                            key={name}
                            aria-pressed={name === target}
                            disabled={name === 'region' && !available}
                            title={
                                name === 'region'
                                    ? available
                                        ? regionName(selected)
                                        : locked
                                          ? '영역의 이동·크기 잠금을 해제하세요'
                                          : '자유 배치에서 영역 하나를 선택하세요'
                                    : label
                            }
                            onClick={() => {
                                setScope(name);
                                if (name === 'header' || name === 'footer') {
                                    sitePart(grid.current, name)?.scrollIntoView({
                                        block: 'nearest',
                                    });
                                }
                            }}
                        >
                            {name === 'region' && selected?.tag === 'aside' ? '사이드 영역' : label}
                        </button>
                    ))}
                </div>
                {heights ? (
                    <HeightControls
                        layout={layout}
                        margins={margins}
                        measured={bounds.bodyHeight || 0}
                        apply={apply}
                        slider={slider}
                    />
                ) : (
                    <>
                        <div className="ruler-tabs" role="group" aria-label="좌우 여백 연결">
                            <button
                                type="button"
                                aria-pressed={linked}
                                title="왼쪽 여백을 기준으로 양쪽을 맞춥니다"
                                onClick={() => link(true)}
                            >
                                대칭
                            </button>
                            <button
                                type="button"
                                aria-pressed={!linked}
                                onClick={() => link(false)}
                            >
                                개별
                            </button>
                        </div>
                        {Object.keys(labels).map((side) => (
                            <Measure
                                key={key + side}
                                label={labels[side]}
                                ariaLabel={labels[side] + ' 여백'}
                                min={minimum(side)}
                                value={bounds[side]}
                                max={limit(side)}
                                change={(n) => commit(nextPair(side, n))}
                            />
                        ))}
                        {(bounds.leftMin || bounds.rightMin) > 0 && (
                            <span className="ruler-minimum">
                                {bounds.leftMin && bounds.rightMin
                                    ? '양쪽'
                                    : bounds.leftMin
                                      ? '왼쪽'
                                      : '오른쪽'}{' '}
                                사이드 최소 {Math.max(bounds.leftMin || 0, bounds.rightMin || 0)}px
                            </span>
                        )}
                        <output>
                            {region ? regionName(selected) : targets[target]} 폭{' '}
                            <b>{Math.round(span - left - right)}</b> px
                        </output>
                        <button
                            type="button"
                            onClick={() => {
                                setLinks({ ...links, [key]: !region });
                                commit(null);
                            }}
                        >
                            {region
                                ? selected?.position?.overlap
                                    ? '전체 폭에 맞춤'
                                    : selected?.position?.zone && selected.position.zone !== 'main'
                                      ? '구역에 맞춤'
                                      : '본문에 맞춤'
                                : '기본값 복원'}
                        </button>
                    </>
                )}
            </div>
            {!heights && (
                <div
                    className="ruler-rail"
                    style={{
                        width,
                        left: bounds.railLeft,
                        '--start': origin + left + 'px',
                        '--end': width - origin - span + right + 'px',
                    }}
                >
                    <div className="ruler-paper" />
                    <div className="ruler-ticks" aria-hidden="true">
                        {Array.from({ length: Math.ceil(width / 100) }, (_, i) => (
                            <i key={i}>{i * 100}</i>
                        ))}
                    </div>
                    {handle('left')}
                    {handle('right')}
                </div>
            )}
        </fieldset>
    );
}
