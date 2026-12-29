import { setOption } from '../../../shared/site-design.mjs';
import './design-fields.css';

export function ColorField({ label, value, fallback, onChange }) {
    return (
        <div className="design-color">
            <label>
                {label}
                <input
                    type="color"
                    value={value === 'transparent' ? '#ffffff' : (value ?? fallback)}
                    onChange={(e) => onChange(e.target.value)}
                />
            </label>
            <button
                type="button"
                aria-label={label + ' 초기화'}
                disabled={value === undefined}
                onClick={() => onChange(undefined)}
            >
                기본
            </button>
        </div>
    );
}

export function RangeField({
    label,
    value,
    fallback,
    min,
    max,
    step = 1,
    onChange,
    unit = 'px',
    disabled = false,
}) {
    return (
        <label className="design-range">
            {label}
            <output>{value === undefined ? '자동' : value + unit}</output>
            <input
                type="range"
                aria-label={label}
                min={min}
                max={max}
                step={step}
                value={value ?? fallback}
                disabled={disabled}
                onChange={(e) => onChange(Number(e.target.value))}
            />
        </label>
    );
}

export function PaintFields({ value, onChange, color, bg, label }) {
    return (
        <>
            <ColorField
                label={label + ' 글자'}
                value={value?.color}
                fallback={color}
                onChange={(next) => onChange(setOption(value, 'color', next))}
            />
            <ColorField
                label={label + ' 배경'}
                value={value?.bg}
                fallback={bg}
                onChange={(next) => onChange(setOption(value, 'bg', next))}
            />
        </>
    );
}
