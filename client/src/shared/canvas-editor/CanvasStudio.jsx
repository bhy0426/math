import BackgroundObject from './BackgroundObject';
import { useContext } from 'react';
import { GalleryActions, useGalleryScope } from './GalleryActions';
import ConditionTools from './ConditionTools';
import { removeObjects, insertObjects, removable, isRequired } from './conditions.mjs';
import { copyBoxes } from './region-parts.mjs';
import { useEditorMenu } from '../EditorMenu';
import { createPortal } from 'react-dom';
import { useRef, useState, useLayoutEffect } from 'react';
import EditorLibrary from '../EditorLibrary';
import { editorCommand } from '../editor-keys.mjs';
import useEditHistory from '../useEditHistory';
import {
    isBannerAsset,
    isPresetImage,
    maxBoxes,
    canvasHeight,
    canvasWidth,
} from '../../../../shared/banner-layout.mjs';
import CanvasView from './CanvasView';
import CanvasToolbar from './CanvasToolbar';
import BoxTools from './BoxTools';
import FramePanel from './FramePanel';
import { alignBoxes, moveBoxes, resizeBox, rotateBox, updateBox } from './geometry.mjs';
import { placeFrame, textBox } from './presets.mjs';
import './canvas-studio.css';

// 상자의 배치와 편집 이력은 각 작업 영역에만 속한다. 바깥 배경은 호출한 화면이 그린다.
export default function CanvasStudio({
    boxes,
    onChange,
    busy,
    setUploading,
    defaultTarget,
    stageClass = 'canvas-stage',
    title,
    renderFrame,
    overlay = false,
    target,
    onInspect,
    backgroundTools,
    surface,
    paper,
    banner,
    restoreBanner,
    multipleBanners,
    areaTools,
    directEdit,
    directHistory,
}) {
    // 템플릿을 열면 바닥의 배경 대신 첫 문구를 바로 편집할 수 있게 한다.
    const parent = useContext(GalleryActions);
    const local = useGalleryScope(null, boxes);
    const [selection, select] = useState(() => {
        if (directEdit) return [];
        const title = boxes.findIndex((box) => box.kind === 'text');
        return boxes.length ? [Math.max(0, title)] : [];
    });
    const originalCount = boxes.filter((b) => b.part).length;
    const addedCount = boxes.length - originalCount;
    const selected = selection.filter((index) => index < boxes.length);
    const [multiple, setMultiple] = useState(false);
    const [panel, setPanel] = useState('');
    const [state, setState] = useState('base');
    const mode = panel === 'format' ? state : 'base';
    const [writing, setWriting] = useState(null);
    const part = selected.length === 1 ? boxes[selected[0]].part : null;
    useLayoutEffect(() => {
        if (!onInspect || !part || (mode === 'base' && writing == null)) return;
        onInspect({ part, mode, writing: writing != null });
        return () => onInspect(null);
    }, [part, mode, onInspect, writing]);
    function changePanel(name) {
        setState('base');
        setPanel(name);
    }

    const [guides, setGuides] = useState(null);
    const { remember, undo, redo } = useEditHistory({ boxes, banner, paper }, onHistory);
    const menu = useEditorMenu();
    const [clipboard, setClipboard] = useState([]);
    const textStarted = useRef(false);
    const drag = useRef(null);
    const stage = useRef(null);

    function onHistory({ boxes: next, banner: saved, paper: prior }) {
        select((current) =>
            current.every((i) => i < next.length) ? current : next.length ? [0] : [],
        );
        if (saved && restoreBanner) restoreBanner(saved);
        else if (directEdit) onChange(next);
        else onChange(next, { paper: prior });
    }
    function apply(next) {
        remember({ boxes, banner, paper });
        onChange(next);
    }
    function change(patch) {
        apply(
            boxes.map((box, i) => {
                if (!selected.includes(i)) return box;
                const delta = typeof patch === 'function' ? patch(box) : patch;
                if (
                    !Object.keys(delta).some((key) =>
                        ['x', 'y', 'width', 'height', 'rotation'].includes(key),
                    )
                )
                    return { ...box, ...delta };
                return updateBox(box, delta);
            }),
        );
    }
    function resetStyle() {
        const next = boxes.map((box, i) => {
            if (!selected.includes(i)) return box;
            const { design, ...clean } = box;
            const rest = { ...design };
            if (mode === 'base') {
                for (const key of Object.keys(rest))
                    if (!['hover', 'active'].includes(key)) delete rest[key];
                if (box.origin) {
                    for (const k of [
                        'font',
                        'size',
                        'bold',
                        'italic',
                        'underline',
                        'align',
                        'highlight',
                        'fillOpacity',
                        'color',
                        'borderColor',
                        'borderWidth',
                        'borderStyle',
                    ]) {
                        if (box.origin[k] === undefined) delete clean[k];
                        else clean[k] = box.origin[k];
                    }
                } else {
                    if (box.kind !== 'image')
                        Object.assign(clean, {
                            highlight: 'transparent',
                            fillOpacity: 100,
                            borderStyle: 'none',
                        });
                }
            } else delete rest[mode];
            if (Object.keys(rest).length) clean.design = rest;
            return clean;
        });
        if (JSON.stringify(boxes) !== JSON.stringify(next)) apply(next);
    }
    function setLink(link) {
        const next = boxes.slice();
        const index = selected[0];
        const box = { ...boxes[index] };
        if (link === undefined) delete box.link;
        else box.link = link;
        next[index] = box;
        apply(next);
    }
    // 배열의 끝에 가까운 상자가 앞에 그려진다. 별도의 순서 번호는 저장하지 않는다.
    function reorder(target) {
        const next = boxes.slice();
        const [box] = next.splice(selected[0], 1);
        next.splice(target, 0, box);
        apply(next);
        select([target]);
    }
    function insert(items) {
        if (!items.length || addedCount + items.length > maxBoxes) return;
        apply([...boxes, ...insertObjects(items, boxes)]);
        setMultiple(false);
        select(items.map((_, index) => boxes.length + index));
    }
    function add(photo) {
        if (addedCount >= maxBoxes) return;
        const offset = (addedCount % 6) * 22;
        const box = photo
            ? { kind: 'image', ...photo, x: 555 + offset, y: 70 + offset, width: 256, height: 156 }
            : textBox('텍스트 입력', 410 + offset, 130 + offset, 310, 64, 32);
        insert([box]);
    }
    function addFrame(items) {
        insert(items);
        setPanel('');
        stage.current.focus({ preventScroll: true });
    }
    function remove() {
        if (!removable(boxes, selected).length) return;
        const next = removeObjects(boxes, selected);
        if (next.length === boxes.length) return;
        setPanel('');
        select([]);
        apply(next);
    }
    // 배너의 필수 버튼은 복제·삭제하지 않는다. 여러 상자는 서로의 위치와 순서를 유지한다.
    function paste(items) {
        if (!items.length || addedCount + items.length > maxBoxes) return;
        const indices = items.map((_, i) => i);
        addFrame(moveBoxes(items, indices, 18, 18).boxes);
    }
    function runCommand(command) {
        if (command === 'undo') return undo?.();
        if (command === 'redo') return redo?.();
        if (command === 'delete') return remove();
        if (command === 'paste') return paste(clipboard);
        const items = copyBoxes(boxes, selected);
        if (!items.length) return;
        if (command === 'duplicate') return paste(items);
        setClipboard(items);
        if (command === 'cut') {
            select([]);
            apply(removeObjects(boxes, selected));
        }
    }
    function edit(i) {
        select([i]);
        setMultiple(false);
        if (boxes[i].kind === 'image') return setPanel('replace');
        if (boxes[i].live) return changePanel('format');
        textStarted.current = false;
        setWriting(i);
    }

    // 드래그 중에는 최초 좌표에서의 차이만 반영하고 한 동작을 한 번에 취소한다.
    function begin(event, index, scale) {
        event.stopPropagation();
        if (event.button !== 0 || busy) return;
        stage.current.focus({ preventScroll: true });
        const resizing = event.target.dataset.corner;
        const rotating = event.target.classList.contains('box-rotate');
        const toggle = multiple || event.shiftKey || event.ctrlKey || event.metaKey;
        if (!resizing && !rotating && toggle) {
            select(
                selected.includes(index)
                    ? selected.filter((i) => i !== index)
                    : [...selected, index],
            );
            return;
        }
        const indices = selected.includes(index) ? selected : [index];
        select(indices);
        event.currentTarget.setPointerCapture(event.pointerId);
        const rect = event.currentTarget.getBoundingClientRect();
        drag.current = {
            rotating,
            centerX: rect.x + rect.width / 2,
            centerY: rect.y + rect.height / 2,
            index,
            indices,
            resizing,
            scale,
            scaleY: overlay ? (stage.current.clientHeight || 1) / canvasHeight : scale,
            boxes,
            x: event.clientX,
            y: event.clientY,
            id: event.pointerId,
        };
    }
    function moveChange(next) {
        if (directEdit) onChange(next, drag.current);
        else onChange(next);
    }
    function move(event) {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        const dx = (event.clientX - start.x) / start.scale;
        const dy = (event.clientY - start.y) / start.scaleY;
        if (!start.moved) {
            if (Math.hypot(dx, dy) < 2) return;
            remember({ boxes: start.boxes, banner, paper });
            start.moved = true;
        }
        if (start.rotating) {
            const x = event.clientX - start.centerX,
                y = event.clientY - start.centerY;
            const initial = Math.atan2(start.y - start.centerY, start.x - start.centerX);
            const delta = ((Math.atan2(y, x) - initial) * 180) / Math.PI;
            const step = event.shiftKey ? 15 : 1;
            const degrees = (start.boxes[start.index].rotation || 0) + delta;
            const angle = (((Math.round(degrees / step) * step) % 360) + 360) % 360;
            moveChange(
                start.boxes.map((box, i) => (i === start.index ? rotateBox(box, angle) : box)),
            );
            return;
        }
        if (start.resizing)
            return moveChange(resizeBox(start.boxes, start.index, dx, dy, start.resizing));
        const result = moveBoxes(
            start.boxes,
            start.indices,
            dx,
            dy,
            event.altKey ? 0 : 4 / start.scale,
        );
        moveChange(result.boxes);
        setGuides(result.guides);
    }
    function end(event) {
        if (event.pointerId !== drag.current?.id) return;
        drag.current = null;
        setGuides(null);
    }
    function keyDown(event) {
        const command = editorCommand(event);
        if (command === 'save' || (directEdit && ['undo', 'redo'].includes(command))) return;
        event.stopPropagation();
        if (event.key === 'Escape' && panel && writing == null) {
            changePanel('');
            return;
        }
        if (writing != null || busy || drag.current || panel === 'library') return;
        if (command) {
            menu.close();
            if (event.repeat && !['undo', 'redo'].includes(command)) {
                event.preventDefault();
                return;
            }
            event.preventDefault();
            return runCommand(command);
        }
        if (event.target !== stage.current || event.altKey || event.nativeEvent.isComposing) return;
        if ((event.ctrlKey || event.metaKey) && event.code === 'KeyA') {
            event.preventDefault();
            select(boxes.map((_, i) => i));
            return;
        }
        const key = event.key;
        if (key === 'Escape') return select([]);
        if (!selected.length) return;
        if (key === 'Backspace') {
            event.preventDefault();
            return remove();
        }
        if (key === 'Enter' && selected.length === 1) {
            event.preventDefault();
            return edit(selected[0]);
        }
        const step = event.shiftKey ? 10 : 1;
        const delta = {
            ArrowUp: [0, -step],
            ArrowDown: [0, step],
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
        }[key];
        if (delta) {
            event.preventDefault();
            apply(moveBoxes(boxes, selected, ...delta).boxes);
        }
    }
    const controls = {
        selected,
        mode,
        guides,
        writing,
        edit: directEdit || edit,
        begin,
        clear: () => select([]),
        finish: () => setWriting(null),
        write: (text) => {
            if (!textStarted.current) {
                remember({ boxes, banner, paper });
                textStarted.current = true;
            }
            const next = boxes.map((box, i) => (i === writing ? { ...box, text } : box));
            onChange(next);
        },
    };
    const canvas = (
        <CanvasView
            overlay={overlay}
            boxes={boxes}
            controls={controls}
            defaultTarget={defaultTarget}
        />
    );
    const scope = parent?.native ? { ...parent, hasSlides: local.hasSlides } : local;
    const stepPrefix = parent?.native ? 'group-' : '';
    const steps = ['previous', 'next']
        .map((a) => stepPrefix + a)
        .filter((a) => !boxes.some((b) => b.link?.action === a));
    const bannerSteps = ['previous', 'next'].filter(
        (a) => !boxes.some((b) => b.link?.action === a),
    );
    const addSteps = steps.length > 0 && (
        <button
            type="button"
            disabled={addedCount + steps.length > maxBoxes}
            onClick={() => addFrame(steps.map(stepBox))}
        >
            넘김 버튼 추가
        </button>
    );
    const label = title || (renderFrame ? '배너' : '자유 배치');
    function context(e) {
        if (busy || writing != null || drag.current) return;
        const box = e.target.closest('.canvas-box[data-index]');
        const index = box ? Number(box.dataset.index) : -1;
        if (index < 0) select([]);
        else if (!selected.includes(index)) select([index]);
        menu.open(e);
    }
    const editable = selected.length === 1;
    const canCopy = menu.point && copyBoxes(boxes, selected).length > 0;
    const movable = selected.length === 1 && !boxes[selected[0]].part;
    const canDelete = removable(boxes, selected).length > 0;
    const canAdd = addedCount < maxBoxes;
    const popup = menu.render(
        label + ' · 상자',
        [
            editable && ['edit', () => (directEdit || edit)(selected[0]), '상자 편집'],
            ['undo', directEdit ? directHistory?.undo : undo],
            ['redo', directEdit ? directHistory?.redo : redo],
            canCopy && ['copy', () => runCommand('copy')],
            canCopy && canDelete && ['cut', () => runCommand('cut')],
            [
                'paste',
                clipboard.length > 0 &&
                    addedCount + clipboard.length <= maxBoxes &&
                    (() => runCommand('paste')),
            ],
            canCopy && [
                'duplicate',
                addedCount + selected.length <= maxBoxes && (() => runCommand('duplicate')),
            ],
            !directEdit && ['add', canAdd && (() => add()), '텍스트 상자 추가'],
            movable &&
                canCopy && [
                    'front',
                    selected[0] < boxes.length - 1 && (() => reorder(boxes.length - 1)),
                    '맨 앞으로',
                ],
            movable &&
                canCopy && [
                    'back',
                    selected[0] > originalCount && (() => reorder(originalCount)),
                    '맨 뒤로',
                ],
            canDelete && ['delete', remove],
        ],
        keyDown,
    );
    const workarea = (
        <div
            ref={stage}
            onContextMenu={context}
            onKeyDown={keyDown}
            className={stageClass}
            tabIndex={0}
            role="group"
            aria-label={label + ' 상자 편집'}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onLostPointerCapture={end}
        >
            {popup}
            {renderFrame ? renderFrame(canvas) : canvas}
            {!overlay && !boxes.length && !renderFrame && (
                <div className="canvas-empty">텍스트 상자나 사진을 추가해 시작하세요.</div>
            )}
        </div>
    );
    const portal =
        target &&
        createPortal(<div className="canvas-studio on-page-tools">{workarea}</div>, target);
    if (directEdit) return portal;
    return (
        <GalleryActions.Provider value={scope}>
            <div className="canvas-studio" contentEditable={false} inert={busy} onKeyDown={keyDown}>
                <CanvasToolbar
                    label={label}
                    boxes={boxes}
                    selected={selected}
                    select={select}
                    mode={mode}
                    setMode={setState}
                    panel={panel}
                    setPanel={changePanel}
                    resetStyle={resetStyle}
                    backgroundTools={
                        <>
                            <BackgroundObject
                                surface={surface}
                                boxes={boxes}
                                value={paper}
                                disabled={addedCount >= maxBoxes}
                                select={(i) => select([i])}
                                create={(b) => {
                                    if (addedCount + b.length > maxBoxes) {
                                        window.alert('배경을 만들려면 상자 공간이 더 필요합니다.');
                                        return;
                                    }
                                    insert(b);
                                    changePanel('format');
                                }}
                            />
                            {!boxes.some((b) => b.layer) && backgroundTools}
                        </>
                    }
                    areaTools={areaTools}
                    multiple={multiple}
                    toggle={() => setMultiple(!multiple)}
                    add={() => add()}
                    remove={remove}
                    edit={() => edit(selected[0])}
                    change={change}
                    undo={undo}
                    redo={redo}
                    align={(axis, edge) => apply(alignBoxes(boxes, selected, axis, edge))}
                >
                    {panel === 'conditions' && (
                        <ConditionTools boxes={boxes} selected={selected} apply={apply} />
                    )}
                    <BoxTools
                        mode={mode}
                        panel={panel}
                        setPanel={changePanel}
                        allowInherit={Boolean(renderFrame)}
                        steps={addSteps}
                        box={selected.length === 1 ? boxes[selected[0]] : null}
                        index={selected.length === 1 ? selected[0] - originalCount : -1}
                        count={addedCount}
                        reorder={(i) => reorder(i + originalCount)}
                        setLink={setLink}
                        add={add}
                        change={change}
                        setUploading={setUploading}
                    />
                </CanvasToolbar>
                {panel === 'library' && (
                    <EditorLibrary
                        boxes={boxes.slice(originalCount)}
                        paper={paper}
                        banner={banner}
                        selected={selected
                            .filter((i) => i >= originalCount)
                            .map((i) => i - originalCount)}
                        apply={(entry) => {
                            if (entry.banner && restoreBanner) {
                                if (
                                    !window.confirm(
                                        '현재 배너 한 장을 보관한 배너로 바꿀까요? 저장 전까지 취소할 수 있습니다.',
                                    )
                                )
                                    return;
                                remember({ boxes, banner });
                                restoreBanner(structuredClone(entry.banner));
                                select([]);
                                setPanel('');
                                return;
                            }
                            addFrame(entry.boxes);
                        }}
                        disabledReason={(entry) => {
                            if (entry.draft) return '페이지 편집의 영역 추가에서 시작하세요.';
                            if (entry.banner && restoreBanner) return '';
                            if (entry.boxes.length + addedCount > maxBoxes)
                                return '남은 상자 수가 부족합니다.';
                            if (
                                renderFrame &&
                                entry.boxes.some(
                                    (box) =>
                                        box.kind === 'image' &&
                                        !box.layer &&
                                        isPresetImage(box.image) &&
                                        !isBannerAsset(box.image),
                                )
                            )
                                return '배너에 넣으려면 기본 사진을 보관함 사진으로 교체해 저장하세요.';
                            return '';
                        }}
                        close={() => setPanel('')}
                    />
                )}
                <div className="canvas-workspace" data-external-stage={target ? true : undefined}>
                    {panel === 'frames' && (
                        <FramePanel
                            available={maxBoxes - addedCount}
                            banner={Boolean(renderFrame)}
                            insert={(name, photo) =>
                                addFrame(placeFrame(name, boxes.slice(originalCount), photo))
                            }
                            close={() => setPanel('')}
                            setUploading={setUploading}
                        />
                    )}
                    {portal || workarea}
                </div>
                <div className="studio-help">
                    <b>{selected.length}개 선택</b>
                    {selected.some((i) => isRequired(boxes[i])) && (
                        <strong className="locked-count" role="status">
                            필수 버튼 {selected.length - removable(boxes, selected).length}개 보호
                            {removable(boxes, selected).length
                                ? ' · ' + removable(boxes, selected).length + '개만 삭제 가능'
                                : ''}
                        </strong>
                    )}
                    <span>
                        더블클릭으로 문구 수정·사진 교체 · 끌어서 이동 · 모서리로 크기 조절 · Ctrl로
                        여러 개 선택 · Shift를 누르고 회전하면 15° 단위
                    </span>
                    <span>{overlay ? '현재 영역 기준' : canvasWidth + ' × ' + canvasHeight}</span>
                </div>
                {multipleBanners && bannerSteps.length > 0 && (
                    <div className="region-canvas-settings">
                        <button
                            type="button"
                            disabled={busy || addedCount + bannerSteps.length > maxBoxes}
                            onClick={() => addFrame(bannerSteps.map(stepBox))}
                        >
                            {bannerSteps.length === 2
                                ? '이전·다음'
                                : bannerSteps[0] === 'previous'
                                  ? '이전'
                                  : '다음'}{' '}
                            버튼을 상자로 배치
                        </button>
                        <small>상자를 지우면 기본 넘김 버튼이 다시 표시됩니다.</small>
                    </div>
                )}
            </div>
        </GalleryActions.Provider>
    );
}

function stepBox(action) {
    const prev = action.endsWith('previous');
    return {
        ...textBox(prev ? '이전' : '다음', prev ? 910 : 1035, 330, 108, 65, 30, '#ffffff'),
        align: 'center',
        highlight: '#183452',
        link: { action },
        design: { hover: { bg: '#c33b0f' } },
    };
}
