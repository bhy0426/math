import BoxAppearance, { NumberField } from './BoxAppearance';
import {
    maxBoxes,
    panelColor,
    minSize,
    maxSize,
    minWidth,
    minHeight,
    maxWidth,
    maxHeight,
    positionLimits,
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

export default function CanvasToolbar({
    label,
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
    children,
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
    const limits = position ? positionLimits(position) : {};
    function turn(delta) {
        change((entry) => ({ rotation: ((entry.rotation || 0) + delta + 360) % 360 }));
    }
    const canRemove = selected.some((i) => boxes[i].kind !== 'button');
    const textOnly = box && selected.every((i) => boxes[i].kind !== 'image');
    return (
        <div className="canvas-ribbon" role="group" aria-label={label + ' 편집 도구'}>
            <div className="ribbon-main">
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
                                    {i + 1}.{' '}
                                    {b.kind === 'image'
                                        ? (panelColor(b.image) ? '도형 · ' : '사진 · ') +
                                          b.alt.slice(0, 10)
                                        : b.text.slice(0, 14)}
                                </option>
                            ))}
                        </select>
                    </div>
                    <small>삽입 및 선택</small>
                </div>
                <fieldset className="ribbon-group" disabled={!textOnly}>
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
                    </div>
                    <small>글꼴</small>
                </fieldset>
                <fieldset className="ribbon-group" disabled={!box}>
                    <div>
                        {lines.map(([value, label]) => (
                            <Tool
                                key={value}
                                label={label}
                                disabled={!textOnly}
                                active={box?.align === value}
                                onClick={() => change({ align: value })}
                            >
                                <i className={'lines ' + value} />
                            </Tool>
                        ))}
                    </div>
                    <div>
                        <Tool
                            label="문구 편집"
                            onClick={edit}
                            disabled={!textOnly || selected.length !== 1}
                        />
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
                                    <svg
                                        width="18"
                                        height="18"
                                        viewBox="0 0 20 20"
                                        aria-hidden="true"
                                    >
                                        <g
                                            transform={
                                                axis === 'y' ? 'rotate(90 10 10)' : undefined
                                            }
                                        >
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
                    <small>상자 정렬 · {selected.length > 1 ? '선택 영역' : label} 기준</small>
                </div>
                <fieldset className="ribbon-group position-fields" disabled={!position}>
                    <div>
                        <span>X</span>
                        {dimension('x', '가로 위치', limits.left, limits.right)}
                        <span>너비</span>
                        {dimension('width', '상자 너비', minWidth, maxWidth)}
                    </div>
                    <div>
                        <span>Y</span>
                        {dimension('y', '세로 위치', limits.top, limits.bottom)}
                        <span>높이</span>
                        {dimension('height', '상자 높이', minHeight, maxHeight)}
                    </div>
                    <small>위치 및 크기 · px</small>
                </fieldset>
                <fieldset className="ribbon-group rotation-fields" disabled={!box}>
                    <div>
                        <NumberField
                            label="회전 각도"
                            min={-360}
                            max={360}
                            value={box?.rotation ?? 0}
                            apply={(angle) => change({ rotation: angle })}
                        />
                        <span>°</span>
                    </div>
                    <div>
                        <Tool label="왼쪽 90도 회전" onClick={() => turn(-90)}>
                            <b>↶</b>
                        </Tool>
                        <Tool label="오른쪽 90도 회전" onClick={() => turn(90)}>
                            <b>↷</b>
                        </Tool>
                        <Tool label="회전 초기화" onClick={() => change({ rotation: 0 })}>
                            0°
                        </Tool>
                    </div>
                    <small>회전</small>
                </fieldset>
            </div>
            <div className="object-tools">
                {position?.kind !== 'image' && (
                    <BoxAppearance box={textOnly ? box : null} change={change} />
                )}
                {children}
            </div>
        </div>
    );
}
