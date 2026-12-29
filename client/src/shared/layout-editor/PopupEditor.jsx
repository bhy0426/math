import { useEditorMenu } from '../EditorMenu';
import { editorCommand } from '../editor-keys.mjs';
import useEditHistory from '../useEditHistory';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { popupLimit, popupSize, validatePopups } from '../../../../shared/page-popups.mjs';
import CanvasStudio from '../canvas-editor/CanvasStudio';
import { textBox } from '../canvas-editor/presets.mjs';
import { PopupFrame, useViewport } from './PagePopups';
import { dragPopup, popupRect } from './popup-position.mjs';
import './popup-editor.css';

function newPopup(number) {
    return {
        id: crypto.randomUUID(),
        name: '팝업 ' + number,
        enabled: true,
        width: 400,
        height: 380,
        x: [5000, 500, 9500][(number - 1) % 3],
        y: 4200 + Math.floor((number - 1) / 3) * 1000,
        color: '#fffaf0',
        boxes: [
            textBox('띵수학', 88, 40, 1004, 37, 52, '#b84113'),
            textBox('새 소식', 88, 92, 1004, 70, 94, '#202d2a'),
        ],
    };
}

function MovablePopup({ item, selected, select, change, edit, viewport }) {
    const drag = useRef(null);
    const rect = popupRect(item, viewport);
    function start(event) {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.focus({ preventScroll: true });
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        select();
        drag.current = {
            edge: event.target.dataset.edge || '',
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            rect,
        };
    }
    function move(event) {
        const from = drag.current;
        if (!from || event.pointerId !== from.id) return;
        change(
            dragPopup(
                from.rect,
                viewport,
                from.edge,
                event.clientX - from.x,
                event.clientY - from.y,
            ),
            from,
        );
    }
    return (
        <PopupFrame
            className="page-popup movable-popup"
            tabIndex={-1}
            data-popup-id={item.id}
            item={item}
            rect={rect}
            preview
            data-selected={selected || undefined}
            data-hidden={!item.enabled || undefined}
            onPointerDown={start}
            onPointerMove={move}
            onLostPointerCapture={() => {
                drag.current = null;
            }}
            onDoubleClick={edit}
        >
            {selected &&
                ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((edge) => (
                    <i key={edge} data-edge={edge} aria-hidden="true" />
                ))}
        </PopupFrame>
    );
}

function PopupContents({ item, done, cancel, uploading, setUploading }) {
    const [boxes, setBoxes] = useState(item.boxes);
    const [error, setError] = useState('');
    function discard() {
        if (
            !uploading &&
            (JSON.stringify(item.boxes) === JSON.stringify(boxes) ||
                window.confirm('내용 편집을 취소할까요?'))
        )
            cancel();
    }
    function finish() {
        try {
            validatePopups([{ ...item, boxes }]);
            done(boxes);
        } catch (e) {
            setError(e.message);
        }
    }
    return (
        <div
            className="popup-contents"
            style={{
                '--popup-color': item.color,
                '--popup-ratio': item.width + '/' + item.height,
                '--popup-width': item.width + 'px',
            }}
        >
            <div className="popup-bar">
                <strong>{item.name} · 내용 편집</strong>
                <span>
                    {item.width} × {item.height} px
                </span>
                {error && <span role="alert">{error}</span>}
                <button type="button" disabled={uploading} onClick={discard}>
                    취소
                </button>
                <button
                    type="button"
                    disabled={uploading}
                    className="popup-primary"
                    onClick={finish}
                >
                    내용 적용
                </button>
            </div>
            <CanvasStudio
                overlay
                title="팝업창"
                boxes={boxes}
                onChange={setBoxes}
                busy={uploading}
                setUploading={setUploading}
            />
        </div>
    );
}

function Dimension({ axis, item, change }) {
    const width = axis === 'width';
    const min = width ? popupSize.minWidth : popupSize.minHeight;
    const max = width ? popupSize.maxWidth : popupSize.maxHeight;
    return (
        <label>
            {width ? '너비' : '높이'}
            <input
                type="number"
                min={min}
                max={max}
                key={item.id + ':' + item[axis]}
                defaultValue={item[axis]}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                }}
                onBlur={(e) => {
                    const input = e.currentTarget;
                    if (!input.value || !input.validity.valid) input.value = item[axis];
                    else change({ [axis]: input.valueAsNumber });
                }}
            />
        </label>
    );
}

export default function PopupEditor({ items, close, apply }) {
    const dialog = useRef(null);
    const viewport = useViewport();
    const [list, restoreList] = useState(items);
    const [chosen, choose] = useState(items.at(-1)?.id);
    const [inside, setInside] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [bottom, setBottom] = useState(false);
    const [error, setError] = useState('');
    const current = list.find((p) => p.id === chosen);
    const menu = useEditorMenu();
    const [clipboard, copy] = useState(null);
    const last = useRef(null);
    const history = useEditHistory({ list, chosen }, (snapshot) => {
        restoreList(snapshot.list);
        choose(snapshot.chosen);
        setError('');
    });
    function setList(next, gesture) {
        if (!gesture || gesture !== last.current) history.remember({ list, chosen });
        last.current = gesture;
        restoreList(next);
    }
    function insert(item) {
        if (!item || list.length >= popupLimit) return;
        const next = {
            ...structuredClone(item),
            id: crypto.randomUUID(),
            name: item.name.slice(0, 35) + ' 복사본',
            x: item.x > 9400 ? item.x - 450 : item.x + 450,
            y: item.y > 9300 ? item.y - 600 : item.y + 600,
        };
        setList([...list, next]);
        choose(next.id);
    }
    function run(action) {
        menu.close();
        if (action === 'undo' || action === 'redo') return history[action]?.();
        if (action === 'paste') return insert(clipboard);
        if (!current) return;
        if (action === 'duplicate') return insert(current);
        if (action === 'copy' || action === 'cut') copy(current);
        if (action === 'delete' || action === 'cut') remove(action === 'cut');
    }
    function shortcut(event) {
        const action = editorCommand(event);
        if (!action || uploading) return;
        if (action === 'save') {
            event.preventDefault();
            if (event.repeat) return;
            if (event.target.matches?.('input[type=number]')) event.target.blur();
            requestAnimationFrame(() => dialog.current?.querySelector('.popup-primary')?.click());
        } else if (!inside) {
            event.preventDefault();
            if (!event.repeat || ['undo', 'redo'].includes(action)) run(action);
        }
    }
    useEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);
    // 적용/삭제로 포커스된 상자가 사라져도 명령을 뒤의 페이지로 넘기지 않는다.
    useEffect(() => {
        const node = dialog.current;
        if (node.open && !node.contains(document.activeElement))
            node.focus({ preventScroll: true });
    }, [inside, chosen, menu.point]);
    function change(id, patch, gesture) {
        setError('');
        setList(
            list.map((item) => (item.id === id ? { ...item, ...patch } : item)),
            gesture,
        );
    }
    const patch = (values) => change(chosen, values);
    function add() {
        let number = list.length + 1;
        while (list.some((p) => p.name === '팝업 ' + number)) number++;
        const item = newPopup(number);
        setList([...list, item]);
        choose(item.id);
        setError('');
    }
    function remove(cut = false) {
        if (cut !== true && !window.confirm('선택한 팝업창을 삭제할까요?')) return;
        const remaining = list.filter((item) => item.id !== chosen);
        setList(remaining);
        choose(remaining.at(-1)?.id);
        setError('');
    }
    function cancel() {
        if (uploading) return;
        if (inside) {
            setInside(false);
            return;
        }
        if (
            JSON.stringify(items) === JSON.stringify(list) ||
            window.confirm('팝업창 변경을 취소할까요?')
        )
            close();
    }
    function commit() {
        try {
            const next = validatePopups(list);
            if (JSON.stringify(items) === JSON.stringify(next)) close();
            else apply(next);
        } catch (e) {
            setError(e.message);
        }
    }
    return createPortal(
        <dialog
            ref={dialog}
            aria-label="팝업창 설정"
            data-popup-editor=""
            onKeyDown={shortcut}
            onContextMenu={(e) => {
                if (inside || e.target.closest('.popup-dock,.region-menu')) return;
                const id = e.target.closest('[data-popup-id]')?.dataset.popupId;
                choose(id);
                menu.open(e);
            }}
            onCancel={(event) => {
                event.preventDefault();
                if (!inside) cancel();
            }}
        >
            {inside ? (
                <PopupContents
                    item={current}
                    uploading={uploading}
                    setUploading={setUploading}
                    cancel={cancel}
                    done={(boxes) => {
                        patch({ boxes });
                        setInside(false);
                    }}
                />
            ) : (
                <>
                    {menu.render(current?.name || '팝업창', [
                        current && ['edit', () => setInside(true), '내용 편집'],
                        ['undo', history.undo],
                        ['redo', history.redo],
                        current && ['copy', () => run('copy')],
                        current && ['cut', () => run('cut')],
                        ['paste', clipboard && list.length < popupLimit && (() => run('paste'))],
                        current && [
                            'duplicate',
                            list.length < popupLimit && (() => run('duplicate')),
                        ],
                        ['add', list.length < popupLimit && add, '팝업 추가'],
                        current && ['center', () => patch({ x: 5000, y: 5000 }), '가운데'],
                        current && [
                            'front',
                            list.at(-1) !== current &&
                                (() => setList([...list.filter((i) => i !== current), current])),
                            '맨 앞으로',
                        ],
                        current && ['delete', () => run('delete')],
                        ['save', commit, '배치에 적용'],
                    ])}
                    {list.map((item) => (
                        <MovablePopup
                            key={item.id}
                            item={item}
                            viewport={viewport}
                            selected={chosen === item.id}
                            select={() => choose(item.id)}
                            change={(values, gesture) => change(item.id, values, gesture)}
                            edit={() => {
                                choose(item.id);
                                setInside(true);
                            }}
                        />
                    ))}
                    <div className="popup-dock" data-bottom={bottom || undefined}>
                        <div className="popup-bar">
                            <strong>팝업창</strong>
                            {current && (
                                <select
                                    aria-label="팝업 선택"
                                    value={chosen}
                                    onChange={(e) => {
                                        choose(e.target.value);
                                        dialog.current.focus({ preventScroll: true });
                                    }}
                                >
                                    {list.map((p, i) => (
                                        <option value={p.id} key={p.id}>
                                            {i + 1}. {p.name}
                                            {p.enabled ? '' : ' (숨김)'}
                                        </option>
                                    ))}
                                </select>
                            )}
                            <button
                                type="button"
                                disabled={list.length >= popupLimit}
                                onClick={add}
                            >
                                ＋ 팝업 추가
                            </button>
                            <span>
                                {list.length} / {popupLimit}
                            </span>
                            <button type="button" onClick={() => setBottom(!bottom)}>
                                {bottom ? '도구 위로' : '도구 아래로'}
                            </button>
                            <button type="button" onClick={cancel}>
                                취소
                            </button>
                            <button type="button" className="popup-primary" onClick={commit}>
                                배치에 적용
                            </button>
                        </div>
                        {current && (
                            <div className="popup-options">
                                <input
                                    aria-label="팝업 이름"
                                    value={current.name}
                                    maxLength={40}
                                    onChange={(e) => patch({ name: e.target.value })}
                                />
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={current.enabled}
                                        onChange={(e) => patch({ enabled: e.target.checked })}
                                    />
                                    표시
                                </label>
                                <Dimension axis="width" item={current} change={patch} />
                                <Dimension axis="height" item={current} change={patch} />
                                <label>
                                    배경
                                    <input
                                        type="color"
                                        value={current.color}
                                        onChange={(e) => patch({ color: e.target.value })}
                                    />
                                </label>
                                <button type="button" onClick={() => patch({ x: 5000, y: 5000 })}>
                                    가운데
                                </button>
                                <button
                                    type="button"
                                    disabled={list.at(-1) === current}
                                    onClick={() =>
                                        setList([...list.filter((p) => p !== current), current])
                                    }
                                >
                                    맨 앞으로
                                </button>
                                <button
                                    type="button"
                                    className="popup-edit"
                                    onClick={() => setInside(true)}
                                >
                                    내용 편집
                                </button>
                                <button type="button" onClick={remove}>
                                    삭제
                                </button>
                            </div>
                        )}
                        {error && <div role="alert">{error}</div>}
                    </div>
                    {!list.length && (
                        <div className="popup-empty">
                            <strong>이 페이지에 등록된 팝업이 없습니다.</strong>
                            <button type="button" onClick={add}>
                                첫 팝업 만들기
                            </button>
                        </div>
                    )}
                </>
            )}
        </dialog>,
        document.body,
    );
}
