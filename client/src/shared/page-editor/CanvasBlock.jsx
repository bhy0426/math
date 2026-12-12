import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { store, useBlockProps } from '@wordpress/block-editor';
import { createBlock, getBlockType, registerBlockType } from '@wordpress/blocks';
import { ToolbarButton } from '@wordpress/components';
import { useDispatch, useRegistry } from '@wordpress/data';
import { canvasBlockName, validateCanvasBoxes } from '../../../../shared/page-canvas.mjs';
import { canvasSettings } from './content.mjs';
import CanvasStudio, { textBox } from '../canvas-editor/CanvasStudio';
import CanvasView from '../canvas-editor/CanvasView';

export const CanvasEditing = createContext(null);

// 선택한 본문 블록 바로 뒤에 끼워 넣는다. 선택이 없으면 본문 끝에 붙인다.
export function InsertCanvas({ disabled }) {
    const registry = useRegistry();
    const { insertBlock } = useDispatch(store);
    function insert() {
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
        insertBlock(createBlock(canvasBlockName), index, parent);
    }
    return (
        <ToolbarButton disabled={disabled} onClick={insert}>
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
    useEffect(() => {
        panel.current.scrollIntoView({ block: 'nearest' });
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
                <span>배치를 적용한 뒤 페이지를 저장하세요.</span>
                <button type="button" disabled={uploading} onClick={cancel}>
                    취소
                </button>
                <button type="button" disabled={uploading} onClick={finish}>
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
    const { active, select, busy } = useContext(CanvasEditing);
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
                    boxes={boxes}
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
                        자유 배치 편집
                    </button>
                </div>
            ) : null}
        </div>
    );
}

if (!getBlockType(canvasBlockName)) {
    registerBlockType(canvasBlockName, { ...canvasSettings, edit: Edit });
}
