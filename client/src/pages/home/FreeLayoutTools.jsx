import { useState } from 'react';
import { maxRegionTop, minFreeWidth, regionScale } from '../../../../shared/home-sections.mjs';
import { RegionSettings } from './RegionTools';
import { percent, place } from './free-position.mjs';
import { moveRegion, regionName } from './regions.mjs';

// 숫자를 입력하는 중간에는 강제로 경계값으로 바꾸지 않는다.
function Coordinate({ label, value, max, min = 0, unit = '%', apply }) {
    return (
        <label>
            {label}
            <input
                key={value}
                type="number"
                min={min}
                max={max}
                step={unit === '%' ? 0.01 : 1}
                defaultValue={value}
                onKeyDown={(event) => {
                    if (event.key === 'Escape') event.currentTarget.value = value;
                    if (event.key === 'Enter') event.currentTarget.blur();
                }}
                onBlur={({ currentTarget: input }) => {
                    if (!input.value || !input.validity.valid) input.value = value;
                    if (input.valueAsNumber !== value) apply(input.valueAsNumber);
                }}
            />
            {unit}
        </label>
    );
}

// 도구를 본문과 분리해 완전히 가려진 영역도 선택할 수 있다.
export default function FreeLayoutTools({ layout, selected, select, update, edit }) {
    const [details, setDetails] = useState(false);
    const index = layout.findIndex(({ id }) => id === selected);
    const item = layout[index];
    const { x, y, width } = item.position;
    const last = layout.length - 1;
    const change = (next) => update(layout.map((entry) => (entry === item ? next : entry)));
    const move = (target) => {
        select(item.id);
        update(moveRegion(layout, index, target));
    };
    return (
        <div className="layer-tools">
            <label>
                영역
                <select
                    aria-label="영역 선택"
                    value={item.id}
                    onChange={(event) => {
                        const id = event.target.value;
                        select(id);
                        document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
                    }}
                >
                    {layout
                        .map(({ id }, i) => (
                            <option key={id} value={id}>
                                {i + 1} · {regionName(id)}
                            </option>
                        ))
                        .reverse()}
                </select>
            </label>
            <button type="button" disabled={index === 0} onClick={() => move(0)}>
                맨 뒤로
            </button>
            <button type="button" disabled={index === 0} onClick={() => move(index - 1)}>
                한 단계 뒤로
            </button>
            <button type="button" disabled={index === last} onClick={() => move(index + 1)}>
                한 단계 앞으로
            </button>
            <button type="button" disabled={index === last} onClick={() => move(last)}>
                맨 앞으로
            </button>
            <button type="button" aria-expanded={details} onClick={() => setDetails(!details)}>
                위치·크기
            </button>
            <button type="button" onClick={() => edit(item.id)}>
                선택 영역 편집
            </button>
            <output>
                {width === regionScale
                    ? '좌우 이동은 폭을 줄인 후 · Y ' + y + 'px'
                    : 'X ' + percent(x) + '% · Y ' + y + 'px · 폭 ' + percent(width) + '%'}
            </output>
            {details && (
                <RegionSettings
                    key={item.id}
                    layout={layout}
                    index={index}
                    update={update}
                    change={change}
                >
                    <Coordinate
                        label="왼쪽"
                        value={percent(x)}
                        max={percent(regionScale - width)}
                        apply={(n) => change(place(item, { x: (n * regionScale) / 100 }))}
                    />
                    <Coordinate
                        label="위쪽"
                        value={y}
                        max={maxRegionTop}
                        unit="px"
                        apply={(n) => change(place(item, { y: n }))}
                    />
                    <Coordinate
                        label="너비"
                        value={percent(width)}
                        min={percent(minFreeWidth)}
                        max={percent(regionScale - x)}
                        apply={(n) => change(place(item, { width: (n * regionScale) / 100 }))}
                    />
                </RegionSettings>
            )}
        </div>
    );
}
