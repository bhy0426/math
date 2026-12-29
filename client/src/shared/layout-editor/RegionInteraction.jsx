import { useEffect, useId, useState } from 'react';
import { noteLimit, regionShadows, zoomRange } from '../../../../shared/region-options.mjs';
import { setOption } from '../../../../shared/site-design.mjs';
import { ColorField, RangeField } from '../DesignFields';
import { shadows } from '../canvas-editor/object-design';

const states = {
    base: '기본',
    hover: '마우스 올림',
    active: '누르는 동안',
    selected: '클릭 후 유지',
};
const controls =
    'a,button,input,textarea,select,label,form,video,audio,iframe,details,dialog,[contenteditable],[role="button"],[role="link"],[tabindex]';

// 프레임과 본문의 기존 CSS를 살리고, 지정한 외관만 덧씌운다.
function appearance(value, state, selected) {
    const style = { ...value.base, ...((state === 'hover' || state === 'active') && value.hover) };
    if (selected) Object.assign(style, value.selected);
    if (state === 'active') Object.assign(style, value.active);
    const { bg, borderColor, shadow, zoom } = style;
    return {
        '--reaction-time': (value.transition ?? 180) + 'ms',
        '--reaction-bg': bg,
        '--reaction-border': borderColor,
        '--reaction-shadow': shadows[shadow],
        '--reaction-zoom': zoom == null ? undefined : zoom / 100,
    };
}
function surface(event) {
    const { target, currentTarget } = event;
    if (event.defaultPrevented || !currentTarget.contains(target)) return false;
    const child = target.closest(controls);
    return (
        !child ||
        child === currentTarget ||
        child.hasAttribute('data-area-action') ||
        !currentTarget.contains(child)
    );
}

export function useRegionInteraction(value, name) {
    const [state, setState] = useState('base');
    const [selected, setSelected] = useState(false);
    const noteId = useId();
    useEffect(() => {
        if (!value) {
            setState('base');
            setSelected(false);
        }
    }, [value]);
    if (!value) return {};
    const toggle = value.selected || value.note;
    const style = appearance(value, state, selected);
    const change = () => setSelected((old) => !old);
    const hover = (e) => setState(e.pointerType === 'touch' ? 'base' : 'hover');
    const reset = () => setState('base');
    const events = {
        'data-reaction': style['--reaction-bg'] ? 'bg' : '',
        tabIndex: !toggle && (value.hover || value.active) ? 0 : undefined,
        onPointerEnter: hover,
        onPointerLeave: reset,
        onPointerCancel: reset,
        onPointerUp: hover,
        onPointerDown: (e) => {
            if (e.button === 0 && surface(e)) setState('active');
        },
        onFocus: (e) => {
            if (e.target.matches(':focus-visible')) setState('hover');
        },
        onBlur: reset,
        onKeyDown: (e) => {
            if (e.target === e.currentTarget && [' ', 'Enter'].includes(e.key)) setState('active');
        },
        onKeyUp: (e) => {
            if (e.target === e.currentTarget) setState('hover');
        },
        onClick: (e) => {
            if (toggle && surface(e) && window.getSelection()?.isCollapsed !== false) change();
        },
    };
    const label = value.note ? ['추가 안내', '안내 접기'] : ['선택', '선택 해제'];
    const action = label[Number(selected)];
    const control = toggle && (
        <div className="reaction-action">
            <button
                type="button"
                aria-label={name + ' ' + action}
                aria-pressed={value.note ? undefined : selected}
                aria-expanded={value.note ? selected : undefined}
                aria-controls={value.note ? noteId : undefined}
                onPointerDown={() => setState('active')}
                onKeyDown={(e) => {
                    if ([' ', 'Enter'].includes(e.key)) setState('active');
                }}
                onKeyUp={() => setState('hover')}
                onClick={change}
            >
                {action}
            </button>
            {value.note && (
                <p id={noteId} hidden={!selected}>
                    {value.note}
                </p>
            )}
        </div>
    );
    return { style, events, control };
}

export function InteractionOptions({ value = {}, change }) {
    const [state, setState] = useState('hover');
    const options = value[state] ?? {};
    const configured = Object.keys(value).length > 0;
    function patch(key, v, source = value) {
        const next = setOption(source, key, v);
        change(next && Object.keys(next).some((k) => k !== 'transition') ? next : undefined);
    }
    const set = (key, v) => patch(state, setOption(options, key, v));
    function reset() {
        patch(state, undefined, state === 'selected' ? (setOption(value, 'note') ?? {}) : value);
    }
    return (
        <details className="interaction-options">
            <summary>
                영역 반응 <small>{configured ? '설정됨' : '미설정'}</small>
            </summary>
            <div className="region-choices">
                <div>
                    {Object.entries(states).map(([key, label]) => (
                        <button
                            type="button"
                            key={key}
                            aria-pressed={state === key}
                            onClick={() => setState(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>
            <div className="reaction-sample">
                <div data-reaction="bg" style={appearance(value, state, state === 'selected')}>
                    <div className="region-body">{states[state]}</div>
                </div>
            </div>
            <div className="design-fields">
                <div className="design-grid">
                    <ColorField
                        label="배경"
                        value={options.bg}
                        fallback="#edf4ff"
                        onChange={(v) => set('bg', v)}
                    />
                    <ColorField
                        label="테두리"
                        value={options.borderColor}
                        fallback="#3263ac"
                        onChange={(v) => set('borderColor', v)}
                    />
                    <label>
                        그림자{' '}
                        <select
                            value={options.shadow ?? ''}
                            onChange={(e) => set('shadow', e.target.value || undefined)}
                        >
                            <option value="">기존 유지</option>
                            {Object.entries(regionShadows).map(([key, label]) => (
                                <option key={key} value={key}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </label>
                    <RangeField
                        label="크기"
                        value={options.zoom}
                        fallback={100}
                        min={zoomRange[0]}
                        max={zoomRange[1]}
                        unit="%"
                        onChange={(n) => set('zoom', n)}
                    />
                </div>
                {state === 'selected' && (
                    <label className="reaction-note">
                        추가 안내 문구
                        <input
                            type="text"
                            maxLength={noteLimit}
                            value={value.note ?? ''}
                            placeholder="선택할 때만 펼칠 안내를 입력하세요"
                            onChange={(e) =>
                                patch(
                                    'note',
                                    e.target.value
                                        .replace(/[<>\p{Cc}\u2028\u2029]/gu, '')
                                        .trimStart() || undefined,
                                )
                            }
                        />
                    </label>
                )}
                <RangeField
                    label="전환 시간"
                    min={0}
                    max={2000}
                    step={20}
                    fallback={180}
                    value={value.transition ?? 180}
                    disabled={!configured}
                    unit="ms"
                    onChange={(n) => patch('transition', n)}
                />
            </div>
            <p>
                {state === 'selected'
                    ? '스타일이나 안내를 설정한 뒤 영역을 누르면 선택되고 다시 누르면 해제됩니다.'
                    : '실제 반응은 페이지 미리보기에서 확인하세요.'}{' '}
                링크와 입력란은 기존 기능을 유지합니다.
            </p>
            <div className="reaction-reset">
                <button
                    type="button"
                    disabled={!value[state] && !(state === 'selected' && value.note)}
                    onClick={reset}
                >
                    현재 상태 초기화
                </button>
                <button type="button" disabled={!configured} onClick={() => change(undefined)}>
                    전체 반응 지우기
                </button>
            </div>
        </details>
    );
}
