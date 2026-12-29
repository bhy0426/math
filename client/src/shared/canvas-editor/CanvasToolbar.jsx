import { isRequired, removable } from './conditions.mjs';
import BoxDesign from './BoxDesign';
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
    mode,
    setMode,
    panel,
    setPanel,
    resetStyle,
    backgroundTools,
    areaTools,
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
    const canRemove = removable(boxes, selected).length > 0;
    const textOnly = box && selected.every((i) => boxes[i].kind !== 'image');
    return (
        <div className="canvas-ribbon" role="group" aria-label={label + ' 편집 도구'}>
            <div className="quick-tools">
                <div className="quick-group">
                    <Tool label="실행 취소" onClick={undo} />
                    <Tool label="다시 실행" onClick={redo} />
                    <select
                        aria-label="상자 선택"
                        value={
                            selected.length === 1
                                ? selected[0]
                                : !selected.length && areaTools && panel === 'link'
                                  ? 'area'
                                  : !selected.length && backgroundTools && panel === 'format'
                                    ? 'background'
                                    : ''
                        }
                        onChange={(e) => {
                            if (e.target.value === 'area') {
                                select([]);
                                setPanel('link');
                            } else if (e.target.value === 'background') {
                                const layer = boxes.findIndex((b) => b.layer);
                                select(layer < 0 ? [] : [layer]);
                                setPanel('format');
                            } else select([Number(e.target.value)]);
                        }}
                    >
                        <option disabled value="">
                            {selected.length ? selected.length + '개 선택' : '상자 선택'}
                        </option>
                        {areaTools && <option value="area">영역 전체</option>}
                        {backgroundTools && <option value="background">영역 배경</option>}
                        {boxes.map((b, i) => (
                            <option key={i} value={i}>
                                {i + 1}. {isRequired(b) ? '필수 · ' : b.layer ? '배경 · ' : ''}
                                {b.kind === 'image'
                                    ? (panelColor(b.image) ? '도형 · ' : '사진 · ') +
                                      b.alt.slice(0, 10)
                                    : b.text.slice(0, 14)}
                            </option>
                        ))}
                    </select>
                    <Tool
                        label="문구 편집"
                        onClick={edit}
                        disabled={!textOnly || !position || box?.live}
                    />
                    <Tool label="삭제" onClick={remove} disabled={!canRemove} />
                </div>
                <div className="quick-group">
                    <Tool
                        label="텍스트 상자 추가"
                        onClick={add}
                        disabled={boxes.filter((b) => !b.part).length >= maxBoxes}
                    >
                        ＋ 텍스트
                    </Tool>
                    <Tool
                        label="사진 상자 추가"
                        onClick={() => setPanel(panel === 'add' ? '' : 'add')}
                        active={panel === 'add'}
                        disabled={boxes.filter((b) => !b.part).length >= maxBoxes}
                    >
                        ＋ 사진
                    </Tool>
                    <Tool
                        label={panel === 'frames' ? '프레임 닫기' : '프레임'}
                        onClick={() => setPanel(panel === 'frames' ? '' : 'frames')}
                        active={panel === 'frames'}
                    />
                    <Tool label="프레임 보관함" onClick={() => setPanel('library')}>
                        보관함
                    </Tool>
                </div>
                <div className="quick-group">
                    <Tool
                        label="서식"
                        active={panel === 'format'}
                        onClick={() => setPanel(panel === 'format' ? '' : 'format')}
                    />
                    <Tool
                        label="배치"
                        active={panel === 'arrange'}
                        onClick={() => setPanel(panel === 'arrange' ? '' : 'arrange')}
                    />
                    <Tool
                        label="상자 링크"
                        active={panel === 'link'}
                        onClick={() => setPanel(panel === 'link' ? '' : 'link')}
                    >
                        {areaTools && !selected.length ? '영역 동작' : '링크'}
                    </Tool>
                    <Tool
                        label="조건"
                        active={panel === 'conditions'}
                        onClick={() => setPanel(panel === 'conditions' ? '' : 'conditions')}
                    >
                        조건{position?.rules?.length ? ' ' + position.rules.length : ''}
                    </Tool>
                </div>
            </div>
            <div className="object-tools">
                {panel === 'link' && !selected.length && areaTools}
                {panel === 'link' && !position && (selected.length > 0 || !areaTools) && (
                    <p className="tool-empty" role="status">
                        링크를 설정할 객체 한 개를 선택하세요.
                    </p>
                )}
                {panel === 'format' && !box && !backgroundTools && (
                    <p className="tool-empty" role="status">
                        서식을 바꿀 글자나 사진을 선택하세요.
                    </p>
                )}
                {panel === 'format' && !box && backgroundTools}
                {panel === 'format' && box && (
                    <>
                        <BoxDesign
                            box={box}
                            mode={mode}
                            setMode={setMode}
                            change={change}
                            reset={resetStyle}
                            typeTools={
                                mode === 'base' &&
                                textOnly && (
                                    <div className="ribbon-main type-options">
                                        <fieldset className="ribbon-group" disabled={!textOnly}>
                                            <div>
                                                <select
                                                    aria-label="글꼴"
                                                    value={box?.font || 'sans'}
                                                    onChange={(e) =>
                                                        change({ font: e.target.value })
                                                    }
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
                                                    onClick={() =>
                                                        change({ underline: !box.underline })
                                                    }
                                                >
                                                    <u>U</u>
                                                </Tool>
                                                <label className="ribbon-color" title="글자색">
                                                    A
                                                    <input
                                                        type="color"
                                                        aria-label="글자색"
                                                        value={box?.color || '#000000'}
                                                        onChange={(e) =>
                                                            change({ color: e.target.value })
                                                        }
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
                                        </fieldset>
                                    </div>
                                )
                            }
                        >
                            {textOnly && (
                                <>
                                    {' '}
                                    <label>
                                        글자색
                                        <input
                                            type="color"
                                            aria-label="기본 글자색"
                                            value={box.color || '#000000'}
                                            onInput={(e) => change({ color: e.target.value })}
                                        />
                                    </label>
                                    <BoxAppearance box={box} change={change} />
                                </>
                            )}
                        </BoxDesign>
                    </>
                )}
                {panel === 'arrange' && (
                    <div className="ribbon-main">
                        {' '}
                        <div className="ribbon-group">
                            <div>
                                <Tool label="여러 선택" active={multiple} onClick={toggle} />
                                <Tool
                                    label="전체 선택"
                                    onClick={() => select(boxes.map((_, i) => i))}
                                />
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
                                                        axis === 'y'
                                                            ? 'rotate(90 10 10)'
                                                            : undefined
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
                            <small>
                                상자 정렬 · {selected.length > 1 ? '선택 영역' : label} 기준
                            </small>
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
                                    −90°
                                </Tool>
                                <Tool label="오른쪽 90도 회전" onClick={() => turn(90)}>
                                    +90°
                                </Tool>
                                <Tool label="회전 초기화" onClick={() => change({ rotation: 0 })}>
                                    0°
                                </Tool>
                            </div>
                            <small>회전</small>
                        </fieldset>
                    </div>
                )}
                {children}
            </div>
        </div>
    );
}
