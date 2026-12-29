import { appearanceDefaults, maxBorderWidth } from '../../../../shared/banner-layout.mjs';

export function NumberField({ label, value, min, max, apply }) {
    return (
        <input
            type="number"
            key={value}
            aria-label={label}
            title={label}
            min={min}
            max={max}
            defaultValue={value}
            onBlur={(e) => {
                const number = e.target.valueAsNumber;
                if (number === value) return;
                if (Number.isInteger(number) && number >= min && number <= max) apply(number);
                else e.target.value = value;
            }}
            onKeyDown={(e) => {
                if (e.key === 'Enter') e.target.blur();
            }}
        />
    );
}

export default function BoxAppearance({ box, change }) {
    const { borderStyle, borderWidth, borderColor, fillOpacity, highlight } = {
        ...appearanceDefaults,
        ...box,
    };
    function outline(patch) {
        change((entry) => ({
            ...patch,
            borderStyle:
                !entry.borderStyle || entry.borderStyle === 'none' ? 'solid' : entry.borderStyle,
        }));
    }
    function fill(color) {
        change((entry) => ({ highlight: color, fillOpacity: entry.fillOpacity || 100 }));
    }
    return (
        <fieldset className="appearance-row" aria-label="테두리와 채우기" disabled={!box}>
            <div>
                <b>테두리</b>
                <select
                    aria-label="테두리 모양"
                    value={borderStyle}
                    onChange={(e) => change({ borderStyle: e.target.value })}
                >
                    <option value="none">없음</option>
                    <option value="solid">실선</option>
                    <option value="dashed">파선</option>
                    <option value="dotted">점선</option>
                </select>
                <NumberField
                    label="테두리 두께"
                    value={borderWidth}
                    min={1}
                    max={maxBorderWidth}
                    apply={(width) => outline({ borderWidth: width })}
                />
                <span>px</span>
                <input
                    type="color"
                    aria-label="테두리 색상"
                    title="테두리 색상"
                    value={borderColor}
                    onInput={(e) => outline({ borderColor: e.target.value })}
                />
            </div>
            <div>
                <b>채우기</b>
                <input
                    type="color"
                    aria-label="배경색"
                    title="채우기 색상"
                    data-clear={!highlight || highlight === 'transparent' || undefined}
                    value={!highlight || highlight === 'transparent' ? '#ffffff' : highlight}
                    onInput={(e) => fill(e.target.value)}
                />
                <button
                    type="button"
                    aria-label="배경색 지우기"
                    title="채우기 없음"
                    aria-pressed={highlight === 'transparent'}
                    onClick={() => change({ highlight: 'transparent' })}
                >
                    없음
                </button>
                <span>불투명도</span>
                <NumberField
                    label="채우기 불투명도"
                    value={highlight === 'transparent' ? 0 : fillOpacity}
                    min={0}
                    max={100}
                    apply={(n) =>
                        change((entry) => ({
                            highlight:
                                entry.highlight === 'transparent' ? '#ffffff' : entry.highlight,
                            fillOpacity: n,
                        }))
                    }
                />
                <span>%</span>
            </div>
        </fieldset>
    );
}
