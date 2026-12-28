import { useRef, useState } from 'react';
import EditorLibrary from '../EditorLibrary';
import { editorCommand } from '../editor-keys.mjs';
import useEditHistory from '../useEditHistory';
import {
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
}) {
    // 템플릿을 열면 바닥의 배경 대신 첫 문구를 바로 편집할 수 있게 한다.
    const [selection, select] = useState(() => {
        const title = boxes.findIndex((box) => box.kind === 'text');
        return boxes.length ? [Math.max(0, title)] : [];
    });
    const selected = selection.filter((index) => index < boxes.length);
    const [multiple, setMultiple] = useState(false);
    const [panel, setPanel] = useState('');
    const [writing, setWriting] = useState(null);
    const [guides, setGuides] = useState(null);
    const { remember, undo, redo } = useEditHistory(boxes, onHistory);
    const clipboard = useRef([]);
    const textStarted = useRef(false);
    const drag = useRef(null);
    const stage = useRef(null);

    function onHistory(next) {
        setPanel('');
        select(next.length ? [0] : []);
        onChange(next);
    }
    function apply(next) {
        remember(boxes);
        onChange(next);
    }
    function change(patch) {
        apply(
            boxes.map((box, i) => {
                if (!selected.includes(i)) return box;
                return updateBox(box, typeof patch === 'function' ? patch(box) : patch);
            }),
        );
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
        if (!items.length || boxes.length + items.length > maxBoxes) return;
        apply([...boxes, ...items]);
        setMultiple(false);
        select(items.map((_, index) => boxes.length + index));
    }
    function add(photo) {
        if (boxes.length >= maxBoxes) return;
        const offset = (boxes.length % 6) * 22;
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
        const next = boxes.filter((box, i) => box.kind === 'button' || !selected.includes(i));
        if (next.length === boxes.length) return;
        setPanel('');
        select([]);
        apply(next);
    }
    // 배너의 필수 버튼은 복제·삭제하지 않는다. 여러 상자는 서로의 위치와 순서를 유지한다.
    function paste(items) {
        if (!items.length || boxes.length + items.length > maxBoxes) return;
        const indices = items.map((_, i) => i);
        addFrame(moveBoxes(items, indices, 18, 18).boxes);
    }
    function runCommand(command) {
        if (command === 'undo') return undo?.();
        if (command === 'redo') return redo?.();
        if (command === 'delete') return remove();
        if (command === 'paste') return paste(clipboard.current);
        const items = boxes.filter((box, i) => box.kind !== 'button' && selected.includes(i));
        if (!items.length) return;
        if (command === 'duplicate') return paste(items);
        clipboard.current = items;
        if (command === 'cut') remove();
    }
    function edit(i) {
        select([i]);
        setMultiple(false);
        if (boxes[i].kind === 'image') return setPanel('replace');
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
            boxes,
            x: event.clientX,
            y: event.clientY,
            id: event.pointerId,
        };
    }
    function move(event) {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        const dx = (event.clientX - start.x) / start.scale;
        const dy = (event.clientY - start.y) / start.scale;
        if (!start.moved) {
            if (Math.hypot(dx, dy) < 2) return;
            remember(start.boxes);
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
            onChange(
                start.boxes.map((box, i) => (i === start.index ? rotateBox(box, angle) : box)),
            );
            return;
        }
        if (start.resizing)
            return onChange(resizeBox(start.boxes, start.index, dx, dy, start.resizing));
        const result = moveBoxes(
            start.boxes,
            start.indices,
            dx,
            dy,
            event.altKey ? 0 : 4 / start.scale,
        );
        onChange(result.boxes);
        setGuides(result.guides);
    }
    function end(event) {
        if (event.pointerId !== drag.current?.id) return;
        drag.current = null;
        setGuides(null);
    }
    function keyDown(event) {
        event.stopPropagation();
        if (writing != null || busy || drag.current || panel === 'library') return;
        const command = editorCommand(event);
        if (command && command !== 'save') {
            event.preventDefault();
            return runCommand(command);
        }
        if (event.target !== stage.current || event.altKey || event.nativeEvent.isComposing) return;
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
        guides,
        writing,
        edit,
        begin,
        clear: () => select([]),
        finish: () => setWriting(null),
        write: (text) => {
            if (!textStarted.current) {
                remember(boxes);
                textStarted.current = true;
            }
            const next = boxes.map((box, i) => (i === writing ? { ...box, text } : box));
            onChange(next);
        },
    };
    const canvas = <CanvasView boxes={boxes} controls={controls} defaultTarget={defaultTarget} />;
    const label = title || (renderFrame ? '배너' : '자유 배치');
    return (
        <div className="canvas-studio" contentEditable={false} inert={busy} onKeyDown={keyDown}>
            <CanvasToolbar
                label={label}
                boxes={boxes}
                selected={selected}
                select={select}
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
                <BoxTools
                    panel={panel}
                    setPanel={setPanel}
                    allowInherit={Boolean(renderFrame)}
                    box={selected.length === 1 ? boxes[selected[0]] : null}
                    index={selected.length === 1 ? selected[0] : -1}
                    count={boxes.length}
                    reorder={reorder}
                    setLink={setLink}
                    add={add}
                    change={change}
                    setUploading={setUploading}
                />
            </CanvasToolbar>
            {panel === 'library' && (
                <EditorLibrary
                    boxes={boxes}
                    selected={selected}
                    apply={(entry) => addFrame(entry.boxes)}
                    disabledReason={(entry) => {
                        if (entry.boxes.length + boxes.length > maxBoxes)
                            return '남은 상자 수가 부족합니다.';
                        if (
                            renderFrame &&
                            entry.boxes.some(
                                (box) => box.kind === 'image' && isPresetImage(box.image),
                            )
                        )
                            return '배너에 넣으려면 기본 사진을 보관함 사진으로 교체해 저장하세요.';
                        return '';
                    }}
                    close={() => setPanel('')}
                />
            )}
            <div className="canvas-workspace">
                {panel === 'frames' && (
                    <FramePanel
                        available={maxBoxes - boxes.length}
                        banner={Boolean(renderFrame)}
                        insert={(name, photo) => addFrame(placeFrame(name, boxes, photo))}
                        close={() => setPanel('')}
                        setUploading={setUploading}
                    />
                )}
                <div
                    ref={stage}
                    className={stageClass}
                    tabIndex={0}
                    role="group"
                    aria-label={label + ' 상자 편집'}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={end}
                    onLostPointerCapture={end}
                >
                    {renderFrame ? renderFrame(canvas) : canvas}
                    {!boxes.length && !renderFrame && (
                        <div className="canvas-empty">텍스트 상자나 사진을 추가해 시작하세요.</div>
                    )}
                </div>
            </div>
            <div className="studio-help">
                <b>{selected.length}개 선택</b>
                <span>
                    더블클릭으로 문구 수정·사진 교체 · 끌어서 이동 · 모서리로 크기 조절 · Ctrl로
                    여러 개 선택 · Shift를 누르고 회전하면 15° 단위
                </span>
                <span>
                    {canvasWidth} × {canvasHeight}
                </span>
            </div>
        </div>
    );
}
