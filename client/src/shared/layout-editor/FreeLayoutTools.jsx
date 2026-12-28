import { zoneBox, updatePlacement, lastTop } from './zones.mjs';
import { useState } from 'react';
import { maxRegionTop, minRegionWidth, regionScale } from '../../../../shared/region-layout.mjs';
import { RegionSettings } from './RegionTools';
import { percent, place } from './free-position.mjs';
import { LayerButtons, useRegionActions } from './RegionMenu';
import RegionPicker from './RegionPicker';
import RegionOptions from './RegionOptions';

// 숫자를 입력하는 중간에는 강제로 경계값으로 바꾸지 않는다.
function Coordinate({ disabled, label, value, max, min = 0, unit = '%', apply }) {
    return (
        <label>
            {label}
            <input
                key={value}
                disabled={disabled}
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
export default function FreeLayoutTools({
    layout,
    selected,
    page,
    select,
    update,
    edit,
    group,
    command,
    sections,
}) {
    const [details, setDetails] = useState(false);
    const allowed = useRegionActions(group, '선택 영역 편집');
    const index = layout.findIndex(({ id }) => id === selected);
    const item = layout[index];
    if (!item)
        return (
            <div className="layer-tools">
                <RegionPicker layout={layout} select={select} />
                <output>영역 클릭으로 선택 · Ctrl + 클릭으로 여러 영역 선택</output>
            </div>
        );
    if (group.length > 1)
        return (
            <div className="layer-tools">
                <strong>{group.length}개 영역 선택</strong>
                <button type="button" disabled={!allowed.copy} onClick={() => command('copy')}>
                    복사
                </button>
                <button
                    type="button"
                    disabled={!allowed.duplicate}
                    onClick={() => command('duplicate')}
                >
                    복제
                </button>
                <button type="button" disabled={!allowed.delete} onClick={() => command('delete')}>
                    삭제
                </button>
                <button type="button" onClick={() => select(null)}>
                    선택 해제
                </button>
                <output>드래그 또는 방향키로 함께 이동</output>
            </div>
        );
    const box = page && item.position ? zoneBox(page, item.position) : null;
    const height = () => document.getElementById(item.id)?.offsetHeight ?? item.height;
    const change = (next) => update(layout.map((entry) => (entry === item ? next : entry)));
    const options = (
        <RegionOptions
            key={'options-' + item.id}
            item={item}
            headerScroll={sections.headerScroll}
            apply={(next, header) => {
                const placed = box ? updatePlacement(item, next, page, height()) : next;
                const freeze =
                    page?.footer &&
                    !item.position?.overlap &&
                    placed.position?.overlap &&
                    !sections.margins?.bodyHeight;
                update(
                    layout.map((r) => (r === item ? placed : r)),
                    freeze
                        ? { ...sections.margins, bodyHeight: Math.min(maxRegionTop, page.body) }
                        : undefined,
                    header,
                );
            }}
        />
    );
    const picker = (
        <RegionPicker key={item.id} layout={layout} item={item} select={select} change={change} />
    );
    if (!item.position)
        return (
            <div className="layer-tools">
                {picker}
                {options}
            </div>
        );
    const { x, y, width } = item.position;
    return (
        <div className="layer-tools">
            {picker}
            {allowed.label && (
                <button type="button" onClick={() => edit(item.id)}>
                    {allowed.label}
                </button>
            )}
            <button type="button" aria-expanded={details} onClick={() => setDetails(!details)}>
                위치·크기
            </button>
            <div className="home-tool-group" role="group" aria-label="영역 겹침 순서">
                <LayerButtons layout={layout} index={index} update={update} />
            </div>
            {options}
            <output>
                {item.position.lockMove && '위치 잠금 · '}
                {item.position.lockSize && '크기 잠금 · '}
                {width === regionScale &&
                !item.position.zone &&
                !item.position.lockSize &&
                !item.position.overlap
                    ? '전체 폭 · 가로로 끌면 폭 자동 조절'
                    : 'X ' + percent(x) + '% · Y ' + y + 'px · 폭 ' + percent(width) + '%'}
            </output>
            {details && (
                <RegionSettings
                    sections={sections}
                    box={box}
                    key={'size-' + item.id}
                    layout={layout}
                    index={index}
                    update={update}
                    change={change}
                >
                    <Coordinate
                        label="왼쪽"
                        disabled={item.position.lockMove}
                        value={percent(x)}
                        max={percent(regionScale - width)}
                        apply={(n) => change(place(item, { x: (n * regionScale) / 100 }))}
                    />
                    <Coordinate
                        label="위쪽"
                        disabled={item.position.lockMove}
                        min={box?.minY ?? 0}
                        value={y}
                        max={box ? lastTop(box, height()) : maxRegionTop}
                        unit="px"
                        apply={(n) => change(place(item, { y: n }, box, height()))}
                    />
                    <Coordinate
                        label="너비"
                        disabled={item.position.lockSize}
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
