import {
    maxBoxes,
    minSize,
    maxSize,
    minWidth,
    minHeight,
    canvasWidth,
    canvasHeight,
} from '../../../../shared/banner-layout.mjs';

const lines = [
    ['left', '왼쪽 정렬'],
    ['center', '가운데 정렬'],
    ['right', '오른쪽 정렬'],
];
const positions = {
    x: ['왼쪽 맞춤', '가로 가운데 맞춤', '오른쪽 맞춤'],
    y: ['위쪽 맞춤', '세로 가운데 맞춤', '아래쪽 맞춤'],
};

function Tool({ label, active, onClick, children, disabled }) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            disabled={disabled || !onClick}
            aria-pressed={active}
            onClick={onClick}
        >
            {children || label}
        </button>
    );
}

function NumberField({ label, value, min, max, apply }) {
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

export default function BannerToolbar({
    boxes,
    selected,
    select,
    multiple,
    toggle,
    add,
    remove,
    edit,
    change,
    undo,
    redo,
    align,
}) {
    const box = boxes[selected[0]];
    const position = selected.length === 1 ? box : null;
    function dimension(key, label, min, max) {
        return (
            <NumberField
                label={label}
                value={position?.[key]}
                min={min}
                max={max}
                apply={(n) => change({ [key]: n })}
            />
        );
    }
    const canRemove = selected.some((i) => boxes[i].kind === 'text');
    return (
        <div className="banner-ribbon" role="group" aria-label="배너 편집 도구">
            <div className="ribbon-group">
                <div>
                    <Tool label="실행 취소" onClick={undo}>
                        <b>↶</b>
                    </Tool>
                    <Tool label="다시 실행" onClick={redo}>
                        <b>↷</b>
                    </Tool>
                    <Tool
                        label="텍스트 상자 추가"
                        onClick={add}
                        disabled={boxes.length >= maxBoxes}
                    >
                        ＋ 텍스트 상자
                    </Tool>
                </div>
                <div>
                    <select
                        aria-label="상자 선택"
                        value={selected.length === 1 ? selected[0] : ''}
                        onChange={(e) => select([Number(e.target.value)])}
                    >
                        <option disabled value="">
                            {selected.length ? selected.length + '개 선택' : '상자 선택'}
                        </option>
                        {boxes.map((b, i) => (
                            <option key={i} value={i}>
                                {i + 1}. {b.text.slice(0, 14)}
                            </option>
                        ))}
                    </select>
                </div>
                <small>삽입 및 선택</small>
            </div>
            <fieldset className="ribbon-group" disabled={!box}>
                <div>
                    <select
                        aria-label="글꼴"
                        value={box?.font || 'sans'}
                        onChange={(e) => change({ font: e.target.value })}
                    >
                        <option value="sans">고딕</option>
                        <option value="serif">명조</option>
                        <option value="mono">고정폭</option>
                    </select>
                    <NumberField
                        label="글자 크기"
                        value={box?.size}
                        min={minSize}
                        max={maxSize}
                        apply={(size) => change({ size })}
                    />
                </div>
                <div>
                    <Tool
                        label="굵게"
                        active={box?.bold}
                        onClick={() => change({ bold: !box.bold })}
                    >
                        <strong>B</strong>
                    </Tool>
                    <Tool
                        label="기울임"
                        active={box?.italic}
                        onClick={() => change({ italic: !box.italic })}
                    >
                        <em>I</em>
                    </Tool>
                    <Tool
                        label="밑줄"
                        active={box?.underline}
                        onClick={() => change({ underline: !box.underline })}
                    >
                        <u>U</u>
                    </Tool>
                    <label className="ribbon-color" title="글자색">
                        A
                        <input
                            type="color"
                            aria-label="글자색"
                            value={box?.color || '#000000'}
                            onChange={(e) => change({ color: e.target.value })}
                        />
                    </label>
                    <label className="ribbon-color" title="배경색">
                        ▧
                        <input
                            type="color"
                            aria-label="배경색"
                            value={
                                !box || box.highlight === 'transparent' ? '#fff494' : box.highlight
                            }
                            onInput={(e) => change({ highlight: e.target.value })}
                        />
                    </label>
                    <Tool
                        label="배경색 지우기"
                        onClick={() => change({ highlight: 'transparent' })}
                    >
                        ∅
                    </Tool>
                </div>
                <small>글꼴</small>
            </fieldset>
            <fieldset className="ribbon-group" disabled={!box}>
                <div>
                    {lines.map(([value, label]) => (
                        <Tool
                            key={value}
                            label={label}
                            active={box?.align === value}
                            onClick={() => change({ align: value })}
                        >
                            <i className={'lines ' + value} />
                        </Tool>
                    ))}
                </div>
                <div>
                    <Tool label="문구 편집" onClick={edit} disabled={selected.length !== 1} />
                    <Tool label="삭제" onClick={remove} disabled={!canRemove} />
                </div>
                <small>텍스트</small>
            </fieldset>
            <div className="ribbon-group">
                <div>
                    <Tool label="여러 선택" active={multiple} onClick={toggle} />
                    <Tool label="전체 선택" onClick={() => select(boxes.map((_, i) => i))} />
                </div>
                <div>
                    {Object.entries(positions).map(([axis, names]) =>
                        names.map((name, i) => (
                            <Tool
                                key={name}
                                label={name}
                                disabled={!box}
                                onClick={() => align(axis, i)}
                            >
                                <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
                                    <g transform={axis === 'y' ? 'rotate(90 10 10)' : undefined}>
                                        <path
                                            d={'M' + (2 + 8 * i) + ' 1v18'}
                                            stroke="currentColor"
                                        />
                                        <rect
                                            x={3 + 1 * i}
                                            y="4"
                                            width="12"
                                            height="4"
                                            fill="currentColor"
                                        />
                                        <rect
                                            x={3 + 4 * i}
                                            y="12"
                                            width="6"
                                            height="4"
                                            fill="currentColor"
                                        />
                                    </g>
                                </svg>
                            </Tool>
                        )),
                    )}
                </div>
                <small>상자 정렬 · {selected.length > 1 ? '선택 영역' : '배너'} 기준</small>
            </div>
            <fieldset className="ribbon-group position-fields" disabled={!position}>
                <div>
                    <span>X</span>
                    {dimension('x', '가로 위치', 0, canvasWidth - (position?.width || 0))}
                    <span>너비</span>
                    {dimension('width', '상자 너비', minWidth, canvasWidth - (position?.x || 0))}
                </div>
                <div>
                    <span>Y</span>
                    {dimension('y', '세로 위치', 0, canvasHeight - (position?.height || 0))}
                    <span>높이</span>
                    {dimension('height', '상자 높이', minHeight, canvasHeight - (position?.y || 0))}
                </div>
                <small>위치 및 크기 · px</small>
            </fieldset>
        </div>
    );
}
