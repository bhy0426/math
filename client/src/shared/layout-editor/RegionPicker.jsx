import { useLayoutConfig } from './useLayoutState';
import { useRef, useState } from 'react';
import { regionLabelLimit } from '../../../../shared/region-layout.mjs';

// 번호는 현재 보이는 순서로 계산한다. 선택과 저장에는 항상 변하지 않는 ID를 쓴다.
export default function RegionPicker({ layout, item, select, change }) {
    const { regionName } = useLayoutConfig();
    const [mode, setMode] = useState('closed');
    const trigger = useRef(null);
    const options = useRef(null);
    const visible = layout.filter((region) => !region.hidden);
    const current = visible.indexOf(item);
    const open = mode === 'list';
    const name = item ? regionName(item) : '선택 안 함';

    function choose(id) {
        setMode('closed');
        select(id);
        const region = document.getElementById(id);
        region?.focus({ preventScroll: true });
        region?.scrollIntoView({ block: 'nearest' });
    }

    function finish(input) {
        const value = input.value.trim();
        setMode('closed');
        if (value === name) return;
        const next = { ...item };
        delete next.label;
        if (value && value !== regionName(next)) next.label = value;
        if (next.label !== item.label) change(next);
    }

    function navigate(event) {
        if (mode === 'rename') return;
        if (event.key === 'Escape' && open) {
            setMode('closed');
            trigger.current.focus();
        }
        if (item && event.key === 'F2' && event.target === trigger.current) setMode('rename');
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        const at = visible.findIndex((r) => r.id === event.target.value);
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const index = open ? (at + step + visible.length) % visible.length : Math.max(0, current);
        setMode('list');
        requestAnimationFrame(() => options.current?.children[index]?.focus());
    }

    return (
        <div
            className="region-picker"
            onKeyDown={navigate}
            onBlur={(event) => {
                if (open && !event.currentTarget.contains(event.relatedTarget)) setMode('closed');
            }}
        >
            영역
            {mode === 'rename' ? (
                <label>
                    {current + 1} ·
                    <input
                        autoFocus
                        aria-label="영역 이름"
                        data-commit-on-save=""
                        defaultValue={name}
                        maxLength={regionLabelLimit}
                        placeholder="기본 이름 사용"
                        onFocus={(event) => event.target.select()}
                        onInput={(event) => {
                            const input = event.currentTarget;
                            if (/[<>\u0000-\u001f]/.test(input.value)) {
                                input.value = input.value.replace(/[<>\u0000-\u001f]/g, '');
                            }
                        }}
                        onBlur={(event) => finish(event.currentTarget)}
                        onKeyDown={(event) => {
                            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                            if (event.key === 'Escape') event.currentTarget.value = name;
                            if (['Enter', 'Escape'].includes(event.key)) {
                                event.preventDefault();
                                event.currentTarget.blur();
                            }
                        }}
                    />
                </label>
            ) : (
                <button
                    type="button"
                    ref={trigger}
                    value={item?.id ?? ''}
                    aria-label="영역 선택"
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    title={item ? name + ' · 더블클릭 또는 F2로 이름 변경' : '영역 선택'}
                    onClick={() => setMode(open ? 'closed' : 'list')}
                    onDoubleClick={() => item && setMode('rename')}
                >
                    {item && current + 1 + ' · '}
                    {name}
                </button>
            )}
            {open && (
                <div ref={options} role="listbox" aria-label="표시 중인 영역">
                    {visible.map((region, index) => (
                        <button
                            type="button"
                            role="option"
                            key={region.id}
                            value={region.id}
                            aria-selected={item?.id === region.id}
                            onClick={() => choose(region.id)}
                        >
                            {index + 1} · {regionName(region)}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
