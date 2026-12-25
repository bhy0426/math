import { useCallback, useEffect, useRef, useState } from 'react';
import useEditingGuard from './useEditingGuard';
import { RichText } from '@wordpress/block-editor';
import { Toolbar, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { useStateWithHistory } from '@wordpress/compose';
import { api } from '../api';
import { guideContent } from '../../../../shared/page-guides.mjs';
import { editorCommand, listenEditorSave } from '../editor-keys.mjs';
import { uploadPageMedia } from '../page-media';
import { createContent, previewHtml } from './content.mjs';
import { CanvasEditing, InsertCanvas, TemplateShelf } from './CanvasBlock';
import { PageHtml } from '../page-content';
import GutenbergEditor from './GutenbergEditor';
import './style.css';

// 기존 페이지의 제목·소개 영역만 편집한다. 강좌·회원 등 React 기능 영역은 건드리지 않는다.
export default function PageEditor({ slug, heading, fallback, onClose, onSaved }) {
    const [editor, setEditor] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        api('GET', '/pages/' + encodeURIComponent(slug) + '/edit', undefined, {
            signal: controller.signal,
        })
            .then((page) => {
                // 새 안내문도 실제로 보이는 글부터 편집한다. 발행한 빈 글은 그대로 둔다.
                if (!page.content && page.status === 'draft') page.content = guideContent(slug);
                if (!controller.signal.aborted)
                    setEditor({ page, content: createContent(page.content) });
            })
            .catch((reason) => {
                if (!controller.signal.aborted) setError(reason.message);
            });
        return () => controller.abort();
    }, [slug]);
    if (!editor || editor.page.slug !== slug)
        return (
            <>
                <div className="page-heading">
                    <h2>{heading}</h2>
                </div>
                {fallback}
                <aside className="page-editor-tools">
                    <p role="status">{error || '편집할 내용을 불러오는 중…'}</p>
                    <button type="button" className="admin-edit" onClick={onClose}>
                        닫기
                    </button>
                </aside>
            </>
        );
    return <PageEditing {...editor} onClose={onClose} onSaved={onSaved} />;
}

function PageEditing({ page, content, onClose, onSaved }) {
    const history = useStateWithHistory({
        title: page.title,
        blocks: content.blocks,
    });
    const current = useRef(history.value);
    current.current = history.value;
    const [starter, setStarter] = useState(null);
    const [activeCanvas, setActiveCanvas] = useState(null);
    const [preview, setPreview] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [uploads, setUploads] = useState(0);
    const [message, setMessage] = useState('');
    const saving = useRef(false);
    const saveButton = useRef(null);
    useEffect(() => listenEditorSave(saveButton), []);
    let raw;
    let invalid = '';
    try {
        raw = content.serialize(history.value.blocks);
    } catch (error) {
        invalid = error.message;
    }
    const changed = Boolean(invalid || history.value.title !== page.title || raw !== page.content);
    const dirty = useEditingGuard(changed || Boolean(activeCanvas), busy || uploads > 0);

    const upload = useCallback(async ({ filesList, onFileChange, onError }) => {
        setUploads((count) => count + 1);
        try {
            const media = [];
            for (const file of Array.from(filesList)) media.push(await uploadPageMedia(file));
            onFileChange(media);
            setMessage('사진을 불러왔습니다. 페이지 저장 후 공개됩니다.');
        } catch (error) {
            setMessage(error.message);
            onError?.(error.message);
        } finally {
            setUploads((count) => count - 1);
        }
    }, []);

    async function save(status) {
        if (saving.current || uploads) return;
        if (invalid) {
            setMessage(invalid);
            return;
        }
        if (!history.value.title.trim()) {
            setMessage('페이지 제목을 입력해 주세요.');
            return;
        }
        if (!changed && page.status === status) {
            onClose();
            return;
        }
        saving.current = true;
        setBusy(true);
        setMessage('저장 중…');
        try {
            await api('PUT', '/pages/' + encodeURIComponent(page.slug), {
                title: history.value.title,
                content: raw,
                status,
                revision: page.revision,
            });
            dirty.current = false;
            onSaved();
        } catch (error) {
            setMessage(error.message + ' 입력 내용은 유지되어 있습니다.');
        } finally {
            saving.current = false;
            setBusy(false);
        }
    }
    function cancel() {
        if (!changed || window.confirm('편집 내용을 취소하고 원래 화면으로 돌아갈까요?')) onClose();
    }
    function keyboard(event) {
        if (activeCanvas || busy || uploads) return;
        const command = editorCommand(event);
        if (command !== 'undo' && command !== 'redo') return;
        event.preventDefault();
        event.stopPropagation();
        if (command === 'redo') history.redo();
        else history.undo();
    }
    function tools(inserter = null) {
        if (activeCanvas) return null;
        return (
            <aside className="page-editor-tools" aria-label="영역 편집 도구">
                <strong className="admin-caption">
                    관리자 · {preview ? '미리보기 · 아직 저장되지 않았습니다' : '영역 편집 중'}
                </strong>
                <Toolbar label="영역 편집 작업">
                    <ToolbarGroup>
                        {!preview && inserter}
                        {!preview && <InsertCanvas disabled={busy || uploads > 0} />}
                        {!preview && (
                            <ToolbarButton
                                disabled={busy || uploads > 0}
                                isPressed={settingsOpen}
                                onClick={() => setSettingsOpen(!settingsOpen)}
                            >
                                글·사진 설정
                            </ToolbarButton>
                        )}
                        <ToolbarButton
                            disabled={!history.hasUndo || busy || uploads > 0}
                            onClick={history.undo}
                        >
                            실행 취소
                        </ToolbarButton>
                        <ToolbarButton
                            disabled={!history.hasRedo || busy || uploads > 0}
                            onClick={history.redo}
                        >
                            다시 실행
                        </ToolbarButton>
                        <ToolbarButton
                            disabled={busy || uploads > 0 || Boolean(invalid)}
                            isPressed={preview}
                            onClick={() => setPreview(!preview)}
                        >
                            {preview ? '편집으로 돌아가기' : '미리보기'}
                        </ToolbarButton>
                    </ToolbarGroup>
                    <ToolbarGroup>
                        {page.status === 'draft' && (
                            <ToolbarButton
                                ref={saveButton}
                                disabled={busy || uploads > 0 || Boolean(invalid)}
                                onClick={() => save('draft')}
                            >
                                초안 저장
                            </ToolbarButton>
                        )}
                        <ToolbarButton
                            ref={page.status === 'publish' ? saveButton : null}
                            disabled={busy || uploads > 0 || Boolean(invalid)}
                            onClick={() => save('publish')}
                        >
                            {page.status === 'publish' ? '저장' : '저장하고 공개'}
                        </ToolbarButton>
                        <ToolbarButton disabled={busy || uploads > 0} onClick={cancel}>
                            취소
                        </ToolbarButton>
                    </ToolbarGroup>
                </Toolbar>
                <p role="status">{uploads ? '사진을 업로드하는 중…' : invalid || message}</p>
            </aside>
        );
    }
    return (
        <div className="page-editor" onKeyDownCapture={keyboard}>
            <div className="page-heading">
                {preview ? (
                    <h2>{history.value.title}</h2>
                ) : (
                    <RichText
                        tagName="h2"
                        className="page-editor-heading"
                        value={history.value.title
                            .replaceAll('&', '&amp;')
                            .replaceAll('<', '&lt;')
                            .replaceAll('>', '&gt;')}
                        allowedFormats={[]}
                        disableLineBreaks
                        __unstablePastePlainText
                        readOnly={busy}
                        onChange={(html) => {
                            const value = document.createElement('div');
                            value.innerHTML = html;
                            history.setValue(
                                { ...current.current, title: value.textContent },
                                true,
                            );
                        }}
                    />
                )}
                <span role="status" className="admin-caption">
                    관리자 · {preview ? '미리보기' : '편집 중'}
                </span>
            </div>
            <p />
            {preview ? (
                <>
                    <PageHtml
                        preview
                        className="page-body page-editor-canvas is-preview"
                        onClick={(event) => {
                            if (event.target.closest('a')) event.preventDefault();
                        }}
                        html={previewHtml(raw)}
                    />
                    {tools()}
                </>
            ) : (
                <CanvasEditing.Provider
                    value={{
                        starter,
                        setStarter,
                        active: activeCanvas,
                        select: setActiveCanvas,
                        busy: busy || uploads > 0,
                    }}
                >
                    <GutenbergEditor
                        beforeBlocks={
                            !activeCanvas && (
                                <TemplateShelf
                                    slug={page.slug}
                                    empty={!history.value.blocks.length}
                                />
                            )
                        }
                        value={history.value.blocks}
                        onInput={(blocks) => history.setValue({ ...current.current, blocks }, true)}
                        onChange={(blocks) => history.setValue({ ...current.current, blocks })}
                        upload={upload}
                        settingsOpen={settingsOpen && !activeCanvas}
                        protectedIds={content.protectedIds}
                        protectedHtml={content.protectedHtml}
                        busy={busy}
                    >
                        {tools}
                    </GutenbergEditor>
                </CanvasEditing.Provider>
            )}
        </div>
    );
}
