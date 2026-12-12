import { useRef, useState } from 'react';
import { maxBoxes, canvasHeight, canvasWidth } from '../../../../shared/banner-layout.mjs';
import { BannerContent } from './Banner';
import BannerCanvas from './BannerCanvas';
import BannerToolbar from './BannerToolbar';
import { alignBoxes, moveBoxes, resizeBox, rotateBox, updateBox } from './bannerGeometry.mjs';
import './banner-studio.css';

function textBox(text, x, y, width, height, size, color = '#0b1e35') {
    return {
        kind: 'text',
        text,
        x,
        y,
        width,
        height,
        size,
        color,
        font: 'sans',
        bold: true,
        italic: false,
        underline: false,
        align: 'left',
        highlight: 'transparent',
    };
}

// 처음 편집할 때만 기존 문구에 위치를 지정한다. 화면을 여는 것만으로는 저장하지 않는다.
function initialBoxes(item) {
    const titleSize = item.title.length > 11 || item.accent.length > 10 ? 39 : 51;
    return [
        textBox(item.kicker, 76, 64, 490, 32, 18, '#0356ad'),
        textBox(item.title, 76, 106, 512, 61, titleSize),
        textBox(item.accent, 76, 167, 512, 61, titleSize, '#064fbe'),
        { ...textBox(item.text, 76, 234, 500, 57, 17, '#2d445d'), bold: false },
        {
            ...textBox(
                item.button,
                76,
                305,
                Math.max(166, item.button.length * 17 + 62),
                48,
                16,
                '#ffffff',
            ),
            kind: 'button',
            highlight: '#112846',
            align: 'center',
        },
    ].filter((box) => box.text);
}

export default function BannerStudio({ item, update, busy }) {
    const [original] = useState(() => initialBoxes(item));
    const boxes = item.boxes ?? original;
    const [selected, select] = useState([0]);
    const [multiple, setMultiple] = useState(false);
    const [writing, setWriting] = useState(null);
    const [guides, setGuides] = useState(null);
    const [past, setPast] = useState([]);
    const [future, setFuture] = useState([]);
    const textStarted = useRef(false);
    const drag = useRef(null);
    const stage = useRef(null);

    function display(next) {
        const button = next.find((box) => box.kind === 'button').text;
        const result = { ...item, button, boxes: next };
        if (next === original) delete result.boxes;
        update(result);
    }
    function remember(snapshot) {
        setPast((history) => [...history.slice(-39), snapshot]);
        setFuture([]);
    }
    function apply(next) {
        remember(boxes);
        display(next);
    }
    function restore(undo) {
        const history = undo ? past : future;
        if (!history.length) return;
        const next = history.at(-1);
        setPast(undo ? past.slice(0, -1) : [...past, boxes]);
        setFuture(undo ? [...future, boxes] : future.slice(0, -1));
        select([0]);
        display(next);
    }
    function change(patch) {
        apply(
            boxes.map((box, i) => {
                if (!selected.includes(i)) return box;
                return updateBox(box, typeof patch === 'function' ? patch(box) : patch);
            }),
        );
    }
    function add() {
        if (boxes.length >= maxBoxes) return;
        const offset = (boxes.length % 6) * 22;
        const box = textBox('텍스트 입력', 410 + offset, 130 + offset, 310, 64, 32);
        apply([...boxes, box]);
        select([boxes.length]);
    }
    function remove() {
        const next = boxes.filter((box, i) => box.kind === 'button' || !selected.includes(i));
        if (next.length === boxes.length) return;
        select([]);
        apply(next);
    }
    function edit(i) {
        select([i]);
        textStarted.current = false;
        setWriting(i);
    }

    // 드래그 중에는 최초 좌표에서의 차이만 반영하고 한 동작을 한 번에 취소한다.
    function begin(event, index, scale) {
        event.stopPropagation();
        if (event.button !== 0 || busy) return;
        stage.current.focus({ preventScroll: true });
        const resizing = event.target.classList.contains('box-resize');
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
            display(start.boxes.map((box, i) => (i === start.index ? rotateBox(box, angle) : box)));
            return;
        }
        if (start.resizing) return display(resizeBox(start.boxes, start.index, dx, dy));
        const result = moveBoxes(
            start.boxes,
            start.indices,
            dx,
            dy,
            event.altKey ? 0 : 4 / start.scale,
        );
        display(result.boxes);
        setGuides(result.guides);
    }
    function end(event) {
        if (event.pointerId !== drag.current?.id) return;
        drag.current = null;
        setGuides(null);
    }
    function keyDown(event) {
        if (writing != null || busy) return;
        const key = event.key;
        if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') {
            event.preventDefault();
            return restore(!event.shiftKey);
        }
        if (key === 'Escape') return select([]);
        if (!selected.length) return;
        if (key === 'Delete' || key === 'Backspace') {
            event.preventDefault();
            return remove();
        }
        if (key === 'Enter') return edit(selected[0]);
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
            display(next);
        },
    };
    return (
        <div className="banner-studio" inert={busy}>
            <BannerToolbar
                boxes={boxes}
                selected={selected}
                select={select}
                multiple={multiple}
                toggle={() => setMultiple(!multiple)}
                add={add}
                remove={remove}
                edit={() => edit(selected[0])}
                change={change}
                undo={past.length ? () => restore(true) : null}
                redo={future.length ? () => restore(false) : null}
                align={(axis, edge) => apply(alignBoxes(boxes, selected, axis, edge))}
            />
            <div
                ref={stage}
                className="home-banner free-banner"
                tabIndex={0}
                role="group"
                aria-label="배너 상자 편집"
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                onLostPointerCapture={end}
                onKeyDown={keyDown}
            >
                <BannerContent item={item} editing>
                    <BannerCanvas boxes={boxes} controls={controls} />
                </BannerContent>
            </div>
            <div className="studio-help">
                <b>{selected.length}개 선택</b>
                <span>
                    더블클릭으로 문구 수정 · 끌어서 이동 · Shift로 여러 개 선택 · Shift를 누르고
                    회전하면 15° 단위
                </span>
                <span>
                    {canvasWidth} × {canvasHeight}
                </span>
            </div>
        </div>
    );
}
