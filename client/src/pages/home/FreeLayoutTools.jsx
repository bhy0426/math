import { useState } from 'react';
import { maxRegionTop, minRegionWidth, regionScale } from '../../../../shared/home-sections.mjs';
import { RegionSettings } from './RegionTools';
import { percent, place } from './free-position.mjs';
import { LayerButtons } from './RegionMenu';
import { regionName } from './regions.mjs';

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
    if (!item) return null;
    const { x, y, width } = item.position;
    const change = (next) => update(layout.map((entry) => (entry === item ? next : entry)));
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
                        const region = document.getElementById(id);
                        region?.focus({ preventScroll: true });
                        region?.scrollIntoView({ block: 'nearest' });
                    }}
                >
                    {layout
                        .map(
                            ({ id, source, hidden }, i) =>
                                !hidden && (
                                    <option key={id} value={id}>
                                        {i + 1} · {regionName(id, source)}
                                    </option>
                                ),
                        )
                        .reverse()}
                </select>
            </label>
            <LayerButtons layout={layout} index={index} update={update} />
            <button type="button" aria-expanded={details} onClick={() => setDetails(!details)}>
                위치·크기
            </button>
            <button type="button" onClick={() => edit(item.id)}>
                선택 영역 편집
            </button>
            <output>
                {width === regionScale
                    ? '전체 폭 · 가로로 끌면 폭 자동 조절'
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
                        min={percent(minRegionWidth(item.position))}
                        max={percent(regionScale - x)}
                        apply={(n) => change(place(item, { width: (n * regionScale) / 100 }))}
                    />
                </RegionSettings>
            )}
        </div>
    );
}
