import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { store, useBlockProps } from '@wordpress/block-editor';
import { createBlock, getBlockType, registerBlockType } from '@wordpress/blocks';
import { ToolbarButton } from '@wordpress/components';
import { useDispatch, useRegistry } from '@wordpress/data';
import { canvasBlockName, validateCanvasBoxes } from '../../../../shared/page-canvas.mjs';
import { canvasSettings } from './content.mjs';
import { listenEditorSave } from '../editor-keys.mjs';
import CanvasStudio from '../canvas-editor/CanvasStudio';
import { layouts, pageBoxes, textBox } from '../canvas-editor/presets.mjs';
import CanvasView from '../canvas-editor/CanvasView';

export const CanvasEditing = createContext(null);

// 선택한 본문 블록 바로 뒤에 끼워 넣는다. 선택이 없으면 본문 끝에 붙인다.
function useInsertCanvas() {
    const { setStarter } = useContext(CanvasEditing);
    const registry = useRegistry();
    const { insertBlock } = useDispatch(store);
    return function insert(boxes) {
        const editor = registry.select(store);
        let selected = editor.getSelectedBlockClientId();
        let parent = selected ? editor.getBlockRootClientId(selected) : '';
        // 목록 항목처럼 다른 종류의 블록을 넣지 못하는 곳은 목록 다음에 추가한다.
        while (parent && !editor.canInsertBlockType(canvasBlockName, parent)) {
            selected = parent;
            parent = editor.getBlockRootClientId(selected);
        }
        const index = selected
            ? editor.getBlockIndex(selected, parent) + 1
            : editor.getBlockCount();
        const block = createBlock(canvasBlockName);
        setStarter(boxes ? { id: block.clientId, boxes } : null);
        insertBlock(block, index, parent);
    };
}

export function TemplateShelf({ slug, empty }) {
    const insert = useInsertCanvas();
    const { busy } = useContext(CanvasEditing);
    const [expanded, setExpanded] = useState(empty);
    return (
        <details
            className="template-shelf"
            open={expanded}
            onToggle={(event) => setExpanded(event.currentTarget.open)}
        >
            <summary>
                글·사진 기본 틀{' '}
                <span>
                    {empty ? '원하는 배치를 골라 시작하세요.' : '선택한 블록 뒤에 추가합니다.'}
                </span>
            </summary>
            {expanded && (
                <div className="template-options">
                    {Object.entries(layouts).map(([layout, label]) => {
                        const boxes = pageBoxes(slug, layout);
                        return (
                            <button
                                key={layout}
                                type="button"
                                disabled={busy}
                                onClick={() => insert(boxes)}
                                aria-label={label + ' 틀 추가'}
                            >
                                <div aria-hidden="true">
                                    <CanvasView boxes={boxes} preview />
                                </div>
                                <strong>{label}</strong>
                            </button>
                        );
                    })}
                </div>
            )}
        </details>
    );
}

export function InsertCanvas({ disabled }) {
    const insert = useInsertCanvas();
    return (
        <ToolbarButton disabled={disabled} onClick={() => insert()}>
            자유 배치 추가
        </ToolbarButton>
    );
}

// 드래그 중인 상자는 이 영역에서만 관리하고, 적용할 때 한 번만 본문 이력에 넣는다.
function CanvasDraft({ boxes, apply, cancel }) {
    const [items, setItems] = useState(
        () => boxes ?? [textBox('텍스트 입력', 76, 64, 500, 72, 42)],
    );
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const panel = useRef(null);
    const applyButton = useRef(null);
    useEffect(() => {
        panel.current.scrollIntoView({ block: 'nearest' });
        return listenEditorSave(applyButton);
    }, []);
    function finish() {
        try {
            apply(validateCanvasBoxes(items));
        } catch (reason) {
            setError(reason.message);
        }
    }
    return (
        <div className="canvas-draft" ref={panel} onKeyDown={(event) => event.stopPropagation()}>
            <div className="canvas-draft-bar">
                <strong>자유 배치 편집</strong>
                <span>Ctrl+S로 배치를 적용한 뒤 페이지를 저장하세요.</span>
                <button type="button" disabled={uploading} onClick={cancel}>
                    취소
                </button>
                <button type="button" ref={applyButton} disabled={uploading} onClick={finish}>
                    배치 적용
                </button>
            </div>
            <CanvasStudio
                boxes={items}
                onChange={(next) => {
                    setError('');
                    setItems(next);
                }}
                busy={uploading}
                setUploading={setUploading}
            />
            {error && <p role="alert">{error}</p>}
        </div>
    );
}

function Edit({ clientId, attributes, setAttributes }) {
    const { active, select, busy, starter } = useContext(CanvasEditing);
    const { removeBlock } = useDispatch(store);
    const props = useBlockProps({ className: 'page-canvas-block' });
    const { boxes } = attributes;
    useEffect(() => {
        if (!boxes) select(clientId);
        return () => select((current) => (current === clientId ? null : current));
    }, [clientId, select, boxes]);
    return (
        <div {...props}>
            {active === clientId ? (
                <CanvasDraft
                    boxes={boxes ?? (starter?.id === clientId ? starter.boxes : null)}
                    apply={(next) => {
                        setAttributes({ boxes: next });
                        select(null);
                    }}
                    cancel={() => {
                        if (!boxes) removeBlock(clientId);
                        select(null);
                    }}
                />
            ) : boxes ? (
                <div className="canvas-block-preview">
                    <CanvasView boxes={boxes} preview />
                    <button
                        className="admin-edit"
                        type="button"
                        disabled={busy || Boolean(active)}
                        onClick={() => select(clientId)}
                    >
                        영역 편집
                    </button>
                </div>
            ) : null}
        </div>
    );
}

if (!getBlockType(canvasBlockName)) {
    registerBlockType(canvasBlockName, { ...canvasSettings, edit: Edit });
}
