import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { RichText } from '@wordpress/block-editor';
import { Toolbar, ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { useStateWithHistory } from '@wordpress/compose';
import { openPageEditor, savePageEditor } from '../wordpress';
import { configurePageMedia, uploadPageMedia } from './media';
import { createContent } from './content.mjs';
import WordPressBlocks from './WordPressBlocks';
import './style.css';

// 기존 페이지의 제목·소개 영역만 편집한다. 강좌·회원 등 React 기능 영역은 건드리지 않는다.
export default function PageEditor({ slug, heading, fallback, onClose, onSaved }) {
    const [session, setSession] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        let active = true;
        let closeMedia;
        openPageEditor(slug)
            .then((result) => {
                const content = createContent(result.page.content.raw);
                if (active) {
                    closeMedia = configurePageMedia(result);
                    setSession({ ...result, content });
                }
            })
            .catch((reason) => {
                if (active) setError(reason.message);
            });
        return () => {
            active = false;
            closeMedia?.();
        };
    }, [slug]);
    if (!session)
        return (
            <>
                <div className="page-heading">
                    <h2>{heading}</h2>
                </div>
                {fallback}
                <aside className="page-editor-tools">
                    <p role="status">{error || '편집할 내용을 불러오는 중…'}</p>
                    <button onClick={onClose}>닫기</button>
                </aside>
            </>
        );
    return <PageEditing session={session} onClose={onClose} onSaved={onSaved} />;
}

function PageEditing({ session, onClose, onSaved }) {
    const content = session.content;
    const history = useStateWithHistory({
        title: session.page.title.raw,
        blocks: content.blocks,
    });
    const current = useRef(history.value);
    current.current = history.value;
    const [preview, setPreview] = useState(false);
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [uploads, setUploads] = useState(0);
    const [message, setMessage] = useState('');
    const saving = useRef(false);
    let raw;
    let invalid = '';
    try {
        raw = content.serialize(history.value.blocks);
    } catch (error) {
        invalid = error.message;
    }
    const changed = Boolean(
        invalid ||
        history.value.title !== session.page.title.raw ||
        raw !== session.page.content.raw,
    );
    const dirty = useRef(false);
    dirty.current = changed || busy || uploads > 0;
    const blocker = useBlocker(() => dirty.current);
    useEffect(() => {
        if (blocker.state !== 'blocked') return;
        if (
            !saving.current &&
            !uploads &&
            window.confirm('저장하지 않은 편집 내용이 있습니다. 페이지를 나갈까요?')
        )
            blocker.proceed();
        else blocker.reset();
    }, [blocker, uploads]);
    useEffect(() => {
        function beforeUnload(event) {
            if (!dirty.current) return;
            event.preventDefault();
            event.returnValue = '';
        }
        function beforeLink(event) {
            const link = event.target.closest('[data-leaves-page],a[href]');
            if (
                !link ||
                link.closest('.page-editor-canvas,.page-editor-tools,.page-editor-inspector')
            )
                return;
            if (
                link.matches('a') &&
                link.origin === window.location.origin &&
                !/^\/wp-/.test(link.pathname)
            )
                return;
            if (
                dirty.current &&
                (saving.current ||
                    !window.confirm('저장하지 않은 편집 내용이 있습니다. 페이지를 나갈까요?'))
            ) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
        window.addEventListener('beforeunload', beforeUnload);
        document.addEventListener('click', beforeLink, true);
        return () => {
            window.removeEventListener('beforeunload', beforeUnload);
            document.removeEventListener('click', beforeLink, true);
        };
    }, []);

    const upload = useCallback(
        async ({ filesList, onFileChange, onError }) => {
            setUploads((count) => count + 1);
            try {
                const media = [];
                for (const file of Array.from(filesList)) {
                    if (
                        !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(
                            file.type,
                        ) ||
                        file.size > 10 * 1024 * 1024
                    )
                        throw new Error('JPG·PNG·WebP·GIF 이미지(10MB 이하)를 선택해 주세요.');
                    media.push(await uploadPageMedia(session, file));
                }
                onFileChange(media);
                setMessage('사진을 불러왔습니다. 페이지 저장 후 공개됩니다.');
            } catch (error) {
                setMessage(error.message);
                onError?.(error.message);
            } finally {
                setUploads((count) => count - 1);
            }
        },
        [session],
    );

    async function save() {
        if (saving.current || uploads) return;
        if (invalid) {
            setMessage(invalid);
            return;
        }
        if (!history.value.title.trim()) {
            setMessage('페이지 제목을 입력해 주세요.');
            return;
        }
        if (!changed && session.page.status === 'publish') {
            onClose();
            return;
        }
        saving.current = true;
        setBusy(true);
        setMessage('저장 중…');
        try {
            await savePageEditor(session, history.value.title, raw);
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
        if (
            !(event.ctrlKey || event.metaKey) ||
            event.altKey ||
            !['z', 'y'].includes(event.key.toLowerCase())
        )
            return;
        if (busy || uploads) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.shiftKey || event.key.toLowerCase() === 'y') history.redo();
        else history.undo();
    }
    function tools(inserter = null) {
        return (
            <aside className="page-editor-tools" aria-label="페이지 편집 도구">
                <strong>
                    {preview ? '미리보기 · 아직 저장되지 않았습니다' : 'WordPress 페이지 편집'}
                </strong>
                <Toolbar label="페이지 편집 작업">
                    <ToolbarGroup>
                        {!preview && inserter}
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
                        <ToolbarButton
                            disabled={busy || uploads > 0 || Boolean(invalid)}
                            onClick={save}
                        >
                            {session.page.status === 'publish' ? '저장' : '저장하고 공개'}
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
                <button type="button" disabled>
                    {preview ? '미리보기' : '편집 중'}
                </button>
            </div>
            <p />
            {preview ? (
                <>
                    <div
                        className="wp-content page-editor-canvas is-preview"
                        onClick={(event) => {
                            if (event.target.closest('a')) event.preventDefault();
                        }}
                        dangerouslySetInnerHTML={{
                            __html: raw.replaceAll(
                                'http://127.0.0.1:4001/wp-content/uploads/',
                                '/wp-content/uploads/',
                            ),
                        }}
                    />
                    {tools()}
                </>
            ) : (
                <WordPressBlocks
                    value={history.value.blocks}
                    onInput={(blocks) => history.setValue({ ...current.current, blocks }, true)}
                    onChange={(blocks) => history.setValue({ ...current.current, blocks })}
                    upload={upload}
                    settingsOpen={settingsOpen}
                    protectedIds={content.protectedIds}
                    protectedHtml={content.protectedHtml}
                    busy={busy}
                >
                    {tools}
                </WordPressBlocks>
            )}
        </div>
    );
}
