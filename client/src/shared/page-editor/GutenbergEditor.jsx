import apiFetch from '@wordpress/api-fetch';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
    BlockEditorProvider,
    BlockInspector,
    BlockList,
    BlockTools,
    Inserter,
    store,
} from '@wordpress/block-editor';
import { Button, Modal, Popover, Spinner } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { getBlockType } from '@wordpress/blocks';
import { addFilter } from '@wordpress/hooks';
import { init as paragraph } from '@wordpress/block-library/build-module/paragraph/index.mjs';
import { init as heading } from '@wordpress/block-library/build-module/heading/index.mjs';
import { init as image } from '@wordpress/block-library/build-module/image/index.mjs';
import { init as list } from '@wordpress/block-library/build-module/list/index.mjs';
import { init as listItem } from '@wordpress/block-library/build-module/list-item/index.mjs';
import { init as quote } from '@wordpress/block-library/build-module/quote/index.mjs';
import { init as group } from '@wordpress/block-library/build-module/group/index.mjs';
import { init as columns } from '@wordpress/block-library/build-module/columns/index.mjs';
import { init as column } from '@wordpress/block-library/build-module/column/index.mjs';
import { init as separator } from '@wordpress/block-library/build-module/separator/index.mjs';
import { init as spacer } from '@wordpress/block-library/build-module/spacer/index.mjs';
import { init as buttons } from '@wordpress/block-library/build-module/buttons/index.mjs';
import { init as button } from '@wordpress/block-library/build-module/button/index.mjs';
import { init as html } from '@wordpress/block-library/build-module/html/index.mjs';
import { init as missing } from '@wordpress/block-library/build-module/missing/index.mjs';
import { CONTENT_BLOCKS, previewHtml } from './content.mjs';
import { gutenbergMediaRequest, imageUploadSettings, listPageImages } from './media';
import ImageCrop from './ImageCrop';
import '@wordpress/format-library';
import '@wordpress/components/build-style/style.css';
import '@wordpress/block-editor/build-style/style.css';
import '@wordpress/block-library/build-style/editor.css';

apiFetch.use(gutenbergMediaRequest);
if (import.meta.hot) import.meta.hot.dispose(() => apiFetch.unregister(gutenbergMediaRequest));

// 기본 글·사진 블록만 등록한다. 기존 버튼은 읽기 위해 등록하되 새로 삽입할 수 없다.
const blocks = {
    paragraph,
    heading,
    image,
    list,
    'list-item': listItem,
    quote,
    group,
    columns,
    column,
    separator,
    spacer,
    buttons,
    button,
    html,
    missing,
};
Object.entries(blocks).forEach(([name, init]) => {
    if (!getBlockType(`core/${name}`)) init();
});
const PreservedContext = createContext(new Map());

// 해석할 수 없는 기존 블록은 복구/변환 UI 없이 원문 그대로 보여 준다.
addFilter(
    'editor.BlockListBlock',
    'mathsite/preserved-blocks',
    (Block) =>
        function PreservedBlock(props) {
            const preserved = useContext(PreservedContext);
            if (!preserved.has(props.clientId)) return <Block {...props} />;
            return (
                <div
                    data-block={props.clientId}
                    className="page-editor-preserved"
                    aria-label="기존 내용 · 읽기 전용"
                    dangerouslySetInnerHTML={{
                        __html: previewHtml(preserved.get(props.clientId)),
                    }}
                />
            );
        },
);

// 기본 사진 블록은 라이브러리 버튼의 동작을 사이트에 맡긴다.
function ImageLibrary({ onSelect, render }) {
    const [open, setOpen] = useState(false);
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [editing, setEditing] = useState(null);
    useEffect(() => {
        if (!open) return;
        const request = new AbortController();
        listPageImages(page, request.signal).then(
            (data) => !request.signal.aborted && setResult(data),
            (error) => !request.signal.aborted && setResult({ error: error.message }),
        );
        return () => request.abort();
    }, [open, page]);
    function changePage(next) {
        setResult(null);
        setPage(next);
    }
    function select(image) {
        setOpen(false);
        onSelect(image);
    }
    return (
        <>
            {render({
                open: () => {
                    changePage(1);
                    setEditing(null);
                    setOpen(true);
                },
            })}
            {open && (
                <Modal
                    title={editing ? '사진 자르기·회전' : '사진 보관함'}
                    onRequestClose={() => setOpen(false)}
                >
                    {editing ? (
                        <ImageCrop
                            photo={editing}
                            onSelect={select}
                            onBack={() => setEditing(null)}
                        />
                    ) : (
                        <>
                            {!result && <Spinner />}
                            {result?.error && <p role="alert">{result.error}</p>}
                            {result?.images?.length === 0 && <p>선택할 사진이 없습니다.</p>}
                            <div className="page-image-library">
                                {result?.images?.map((image) => (
                                    <div key={image.id}>
                                        <Button onClick={() => select(image)}>
                                            <img
                                                src={image.sizes?.thumbnail?.url || image.url}
                                                alt=""
                                            />
                                            <span>
                                                {image.alt || image.title || `사진 ${image.id}`}
                                            </span>
                                        </Button>
                                        <Button onClick={() => setEditing(image)}>
                                            자르기·회전
                                        </Button>
                                    </div>
                                ))}
                            </div>
                            {page > 1 && (
                                <Button onClick={() => changePage(page - 1)}>이전 사진</Button>
                            )}
                            {result?.hasNext && (
                                <Button onClick={() => changePage(page + 1)}>다음 사진</Button>
                            )}
                        </>
                    )}
                </Modal>
            )}
        </>
    );
}
addFilter('editor.MediaUpload', 'mathsite/page-images', () => ImageLibrary);

function ProtectExistingBlocks({ protectedIds, busy }) {
    const { setBlockEditingMode } = useDispatch(store);
    useEffect(() => {
        setBlockEditingMode('', busy ? 'disabled' : 'default');
        protectedIds.forEach((id) => setBlockEditingMode(id, 'disabled'));
    }, [protectedIds, setBlockEditingMode, busy]);
    return null;
}

export default function GutenbergEditor({
    value,
    onInput,
    onChange,
    upload,
    settingsOpen,
    beforeBlocks,
    protectedIds,
    protectedHtml,
    busy,
    children,
}) {
    const settings = useMemo(
        () => ({
            allowedBlockTypes: CONTENT_BLOCKS,
            canLockBlocks: false,
            codeEditingEnabled: false,
            canEditHTML: false,
            imageEditing: false,
            mediaUpload: upload,
            ...imageUploadSettings,
            enableOpenverseMediaCategory: false,
            __experimentalBlockDirectory: false,
            __experimentalBlockPatterns: [],
            __experimentalFeatures: {
                color: { custom: true, text: true, background: true },
                typography: { customFontSize: true, lineHeight: true, textAlign: true },
                spacing: {
                    margin: true,
                    padding: true,
                    blockGap: true,
                    units: ['px', 'em', 'rem', '%'],
                },
                border: { color: true, style: true, width: true, radius: true },
            },
        }),
        [upload],
    );
    return (
        <PreservedContext.Provider value={protectedHtml}>
            <BlockEditorProvider
                value={value}
                onInput={onInput}
                onChange={onChange}
                settings={settings}
            >
                <ProtectExistingBlocks protectedIds={protectedIds} busy={busy} />
                {beforeBlocks}
                <BlockTools className="page-body page-editor-canvas editor-styles-wrapper">
                    <BlockList />
                </BlockTools>
                {settingsOpen && (
                    <aside className="page-editor-inspector" aria-label="선택한 글·사진 설정">
                        <BlockInspector />
                    </aside>
                )}
                {children(<Inserter disabled={busy} toggleProps={{ label: '글·사진 추가' }} />)}
                <Popover.Slot />
            </BlockEditorProvider>
        </PreservedContext.Provider>
    );
}
