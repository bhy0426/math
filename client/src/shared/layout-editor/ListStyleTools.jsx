import { listOptions, listDesigns, listSizes, listColors } from '../../../../shared/list-style.mjs';
import { useLayoutConfig } from './useLayoutState';
import './list-style-tools.css';

export default function ListStyleTools({ item, change }) {
    const { slug } = useLayoutConfig();
    const options = listOptions(item, slug);
    if (!options) return null;
    const { listStyle: style = {}, ...original } = item;
    const hidden = style.hidden ?? [];
    function update(key, value) {
        const next = { ...style };
        if (value == null) delete next[key];
        else next[key] = value;
        change(Object.keys(next).length ? { ...original, listStyle: next } : original);
    }
    function toggle(field) {
        const next = hidden.includes(field)
            ? hidden.filter((v) => v !== field)
            : [...hidden, field];
        update('hidden', next.length ? next : null);
    }
    return (
        <details className="list-style-tools">
            <summary>목록 서식</summary>
            <div className="list-style-row">
                <div role="group" aria-label="목록 디자인">
                    {Object.entries({ '': '기본', ...listDesigns }).map(([key, label]) => (
                        <button
                            type="button"
                            key={key}
                            aria-pressed={(style.design ?? '') === key}
                            onClick={() => update('design', key || null)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                {options.columns && (
                    <label>
                        한 줄에
                        <select
                            value={style.columns ?? ''}
                            onChange={(e) => update('columns', Number(e.target.value) || null)}
                        >
                            <option value="">자동</option>
                            {[1, 2, 3].map((n) => (
                                <option key={n} value={n}>
                                    {n}개
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <button type="button" disabled={!item.listStyle} onClick={() => change(original)}>
                    목록 서식 초기화
                </button>
            </div>
            <div className="list-style-row">
                <strong>표시 항목</strong>
                {Object.entries(options.fields).map(([key, label]) => (
                    <label key={key}>
                        <input
                            type="checkbox"
                            checked={!hidden.includes(key)}
                            onChange={() => toggle(key)}
                        />
                        {label}
                    </label>
                ))}
            </div>
            <div className="list-style-grid">
                {Object.entries(listSizes).map(([key, [label, min, max, start]]) => (
                    <label key={key}>
                        {label}
                        <input
                            type="range"
                            min={min}
                            max={max}
                            aria-label={label}
                            value={style[key] ?? start}
                            onChange={(e) => update(key, e.target.valueAsNumber)}
                        />
                        <span>{style[key] == null ? '기본' : style[key] + 'px'}</span>
                    </label>
                ))}
                {Object.entries(listColors).map(([key, [label, fallback]]) => (
                    <div key={key} className="list-style-color">
                        {label}
                        <input
                            type="color"
                            aria-label={label + ' 색상'}
                            value={style[key] ?? fallback}
                            onChange={(e) => update(key, e.target.value)}
                        />
                        <button
                            type="button"
                            disabled={!style[key]}
                            aria-label={label + ' 색상 초기화'}
                            onClick={() => update(key, null)}
                        >
                            기본
                        </button>
                    </div>
                ))}
            </div>
        </details>
    );
}
