import { useState } from 'react';
import { NumberField } from './BoxAppearance';
import { panelColor } from '../../../../shared/banner-layout.mjs';
import './format-tools.css';

const states = { base: '기본', hover: '마우스 올림', active: '누르는 동안' };
const shadow = { none: '없음', soft: '은은하게', raised: '보통', deep: '진하게' };
function Pick({ label, value, options, set }) {
    return (
        <label>
            {label}
            <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
                {Object.entries(options).map(([k, v]) => (
                    <option key={k} value={k}>
                        {v}
                    </option>
                ))}
            </select>
        </label>
    );
}
function Tint({ label, value, set, clear }) {
    const none = !value || value === 'transparent';
    return (
        <span className="format-color">
            <label>
                {label}
                <input
                    type="color"
                    aria-label={label}
                    data-clear={none || undefined}
                    value={none ? '#ffffff' : value}
                    onChange={(e) => set(e.target.value)}
                />
            </label>
            {clear && (
                <button
                    type="button"
                    aria-label={label + ' 투명'}
                    aria-pressed={none}
                    onClick={() => set('transparent')}
                >
                    투명
                </button>
            )}
        </span>
    );
}
function Quant({ label, value, min = 0, max, unit = '', set }) {
    return (
        <label>
            {label}
            <NumberField label={label} min={min} max={max} value={Math.round(value)} apply={set} />
            {unit}
        </label>
    );
}
export function Choices({ label, choices, current, choose }) {
    return (
        <div className="format-choices" role="group" aria-label={label}>
            {Object.entries(choices).map(([id, name]) => (
                <button
                    type="button"
                    key={id}
                    aria-pressed={current === id}
                    onClick={() => choose(id)}
                >
                    {name}
                </button>
            ))}
        </div>
    );
}
function PhotoFormat({ values, set }) {
    return (
        <>
            <Quant
                label="가로 초점"
                value={values.focusX ?? 50}
                max={100}
                unit="%"
                set={set('focusX')}
            />
            <Quant
                label="세로 초점"
                value={values.focusY ?? 50}
                max={100}
                unit="%"
                set={set('focusY')}
            />
            <Quant
                label="사진 확대"
                value={values.crop ?? 100}
                min={100}
                max={220}
                unit="%"
                set={set('crop')}
            />
            <Pick
                label="흐려지는 쪽"
                value={values.edge ?? 'left'}
                options={{ left: '왼쪽', right: '오른쪽', top: '위쪽', bottom: '아래쪽' }}
                set={set('edge')}
            />
            <Quant
                label="흐림 범위"
                value={values.fade ?? 0}
                max={100}
                unit="%"
                set={set('fade')}
            />
        </>
    );
}
function TypeFormat({ values, set, box }) {
    return (
        <>
            <Quant
                label="자간"
                value={values.tracking ?? 0}
                min={-5}
                max={20}
                unit="px"
                set={set('tracking')}
            />
            <Quant
                label="행간"
                value={values.leading ?? 115}
                min={80}
                max={300}
                unit="%"
                set={set('leading')}
            />
            <Pick
                label="강조선"
                value={values.line ?? (box.underline ? 'straight' : 'none')}
                options={{
                    none: '없음',
                    straight: '직선',
                    curve: values.marker ? '곡선' : '물결',
                    dashed: '파선',
                    dot: '점선',
                }}
                set={set('line')}
            />
            {(values.line ? values.line !== 'none' : box.underline) && (
                <>
                    <Tint
                        label="선 색"
                        value={values.lineColor ?? box.color}
                        set={set('lineColor')}
                    />
                    <Quant
                        label="선 굵기"
                        value={values.lineWidth ?? 2}
                        max={12}
                        unit="px"
                        set={set('lineWidth')}
                    />
                    <Quant
                        label="선 간격"
                        value={values.lineOffset ?? 0}
                        min={-6}
                        max={16}
                        unit="px"
                        set={set('lineOffset')}
                    />
                    {values.marker && (
                        <Quant
                            label="기울기"
                            value={values.lineAngle ?? 0}
                            min={-20}
                            max={20}
                            unit="°"
                            set={set('lineAngle')}
                        />
                    )}
                </>
            )}
        </>
    );
}
// 기본값은 실제 요소에서 읽는다. 누르는 동안에는 마우스를 올렸을 때의 서식을 이어받는다.
export default function BoxDesign({ box, mode, setMode, change, reset, typeTools, children }) {
    const [tab, setTab] = useState('paint');
    const image = box.kind === 'image',
        shape = image && panelColor(box.image);
    const state = mode !== 'base';
    const design = box.design ?? {},
        sample = box.sample ?? {};
    const values = {
        ...sample,
        ...design,
        ...(state && { ...sample.hover, ...design.hover, ...design[mode] }),
    };
    const choices = {
        paint: '색상·효과',
        ...(!shape && { details: image ? '사진 조절' : '글자·강조선' }),
        motion: '동작',
    };
    const current = choices[tab] ? tab : 'paint';
    function set(key) {
        return (value) =>
            change((entry) => {
                const next = { ...entry.design };
                const prop = state && key !== 'transition';
                if (prop) next[mode] = { ...next[mode], [key]: value };
                else next[key] = value;
                if (key === 'edge' && next.fade == null) next.fade = values.fade || 30;
                return { design: next };
            });
    }
    return (
        <div className="format-strip">
            <div className="format-line">
                <Choices label="표시 상태" choices={states} current={mode} choose={setMode} />
                {!state && (
                    <Choices
                        label="서식 종류"
                        choices={choices}
                        current={current}
                        choose={setTab}
                    />
                )}
                <button type="button" className="format-reset" onClick={reset}>
                    {state ? '이 상태 초기화' : '서식 초기화'}
                </button>
            </div>
            <div className="format-line format-options">
                {state || current === 'paint' ? (
                    <>
                        {state && (
                            <>
                                {!image && (
                                    <Tint
                                        label="상태 글자색"
                                        value={values.color ?? box.color}
                                        set={set('color')}
                                    />
                                )}
                                {(!image || shape) && (
                                    <Tint
                                        label="상태 배경색"
                                        value={values.bg ?? (shape || box.highlight)}
                                        set={set('bg')}
                                        clear
                                    />
                                )}
                                {box.borderStyle && box.borderStyle !== 'none' && (
                                    <Tint
                                        label="상태 테두리색"
                                        value={values.borderColor ?? box.borderColor}
                                        set={set('borderColor')}
                                    />
                                )}
                                <Quant
                                    label="확대 비율"
                                    value={values.zoom ?? 100}
                                    min={75}
                                    max={135}
                                    unit="%"
                                    set={set('zoom')}
                                />
                            </>
                        )}
                        {!state && children}
                        {sample.card && (
                            <Tint label="카드 배경" value={values.card} set={set('card')} clear />
                        )}
                        <Quant
                            label="모서리"
                            value={values.radius ?? 0}
                            max={80}
                            unit="px"
                            set={set('radius')}
                        />
                        <Pick
                            label="그림자"
                            value={values.shadow ?? 'none'}
                            options={shadow}
                            set={set('shadow')}
                        />
                        <Quant
                            label="전체 불투명도"
                            value={values.opacity ?? 100}
                            max={100}
                            unit="%"
                            set={set('opacity')}
                        />
                        {state && (
                            <Quant
                                label="전환 시간"
                                value={values.transition ?? 0}
                                max={2000}
                                unit="ms"
                                set={set('transition')}
                            />
                        )}
                    </>
                ) : current === 'motion' ? (
                    <>
                        <Pick
                            label="등장 효과"
                            value={values.motion ?? 'none'}
                            options={{
                                none: '없음',
                                fade: '서서히 나타내기',
                                rise: '아래에서 위로',
                                zoom: '확대하며 나타내기',
                                reveal: '왼쪽부터 펼치기',
                            }}
                            set={set('motion')}
                        />
                        {values.motion && values.motion !== 'none' && (
                            <Quant
                                label="재생 시간"
                                value={values.duration ?? 450}
                                min={100}
                                max={3000}
                                unit="ms"
                                set={set('duration')}
                            />
                        )}
                        <small>미리보기에서 처음 나타날 때의 모습을 확인하세요.</small>
                    </>
                ) : image ? (
                    <PhotoFormat values={values} set={set} />
                ) : (
                    <>
                        {typeTools}
                        <TypeFormat values={values} set={set} box={box} />
                    </>
                )}
            </div>
        </div>
    );
}
