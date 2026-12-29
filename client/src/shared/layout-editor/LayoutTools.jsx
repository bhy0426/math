import HelpTip from '../HelpTip';
import { useLayoutConfig } from './useLayoutState';
import EditorLibrary from '../EditorLibrary';
import { editorCommand, listenEditorSave } from '../editor-keys.mjs';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { maxCustomSections } from '../../../../shared/region-layout.mjs';
import useEditingGuard from '../page-editor/useEditingGuard';
import { restoreLayout } from './regions.mjs';

function ResetLayout({ apply, close }) {
    const { name } = useLayoutConfig();
    const dialog = useRef(null);
    const [clearDecoration, setClearDecoration] = useState(false);
    useEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);
    return createPortal(
        <dialog
            ref={dialog}
            className="region-dialog save-review"
            aria-labelledby="reset-title"
            onCancel={close}
        >
            <div className="region-dialog-head">
                <strong>초기 설정</strong>
                <span>{name}</span>
            </div>
            <div className="review-body">
                <h2 id="reset-title">이 페이지를 기본 배치로 되돌릴까요?</h2>
                <p>
                    영역 순서와 크기, 여백, 상단 메뉴 스크롤을 기본값으로 되돌립니다. 자유 영역과
                    사본은 내용 그대로 맨 아래에 배치합니다.
                </p>
                <div className="review-choices">
                    <label>
                        <input
                            type="checkbox"
                            checked={clearDecoration}
                            onChange={(event) => setClearDecoration(event.target.checked)}
                        />
                        <strong>추가 영역과 영역별 꾸밈도 초기화</strong>
                        <span>
                            선택하면 자유 영역과 사본을 제거하고, 기본 영역에 추가한 글·사진 상자와
                            서식, 동작 효과도 지웁니다.
                        </span>
                    </label>
                </div>
                <small>
                    숨김·공개 범위, 원본 글과 업로드 파일, 메인 배너·바로가기, 관리 버튼과 사이트
                    공통 설정은 유지됩니다.
                </small>
                <small>배치를 저장하기 전에는 되돌리거나 변경을 취소할 수 있습니다.</small>
            </div>
            <div className="region-dialog-foot">
                <button type="button" onClick={close}>
                    취소
                </button>
                <button
                    type="button"
                    onClick={() => {
                        apply(clearDecoration);
                        close();
                    }}
                >
                    편집 화면에 적용
                </button>
            </div>
        </dialog>,
        document.body,
    );
}

export default function LayoutTools({
    layoutState,
    popupOpen,
    openPopups,
    add,
    addFrame,
    loadLayout,
    onReset,
    onRestore,
    preview,
    setPreview,
    revert,
    onSave,
    saving,
    layoutOpen,
    toggleLayout,
    command,
    copied,
    extra,
    children,
}) {
    const { layout, free, margins, changed, switchLayout, undo, redo, expand } = layoutState;
    const { name, regionName, library } = useLayoutConfig();
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [resetOpen, setResetOpen] = useState(false);
    const [error, setError] = useState('');
    useEditingGuard(changed || popupOpen, saving);

    useEffect(() => {
        function shortcut(event) {
            if (
                event.defaultPrevented ||
                event.target.closest?.('dialog') ||
                popupOpen ||
                libraryOpen ||
                saving ||
                document.querySelector('[data-moving]')
            )
                return;
            const action = editorCommand(event);
            if (!action || preview || action === 'save') return;
            event.preventDefault();
            if (event.repeat && action !== 'undo' && action !== 'redo') return;
            command(action);
        }
        window.addEventListener('keydown', shortcut);
        return () => window.removeEventListener('keydown', shortcut);
    });

    const saveButton = useRef(null);
    useEffect(() => listenEditorSave(saveButton), []);

    function applyTemplate(entry) {
        if (entry.layout) {
            if (changed && !window.confirm('미저장 배치를 불러온 배치로 바꿀까요?')) return;
            loadLayout(restoreLayout(entry.layout, layout), entry.margins ?? null);
        } else addFrame(entry);
        setError('');
        setLibraryOpen(false);
    }

    async function save() {
        if (saving || !changed || document.querySelector('[data-moving]')) return;
        setError('');
        try {
            await onSave();
        } catch (reason) {
            setError(reason.message);
        }
    }
    return (
        <div
            className="home-tools"
            aria-label={name + ' 페이지 편집'}
            role="group"
            data-free={free && !preview ? '' : undefined}
        >
            <div className="layout-heading">
                <strong>{preview ? '미리보기' : '페이지 편집'}</strong>
                {preview ? (
                    <span>링크 이동은 잠시 멈춥니다.</span>
                ) : (
                    <HelpTip label="페이지 편집">
                        <span className="layout-help-pc">
                            {free
                                ? '영역을 끌어 이동하고 테두리를 끌어 크기를 조절하세요. 우클릭하면 메뉴가 열립니다.'
                                : '영역을 끌어 순서를 바꾸고 배치 설정에서 크기를 조절하세요.'}
                        </span>
                        <span className="layout-help-mobile">
                            모바일에서는 영역이 한 열로 표시됩니다. 위치와 겹침 순서는 PC에서
                            조절하세요.
                        </span>
                    </HelpTip>
                )}
            </div>
            {!preview && (changed || copied) && (
                <span className="layout-status" role="status">
                    {changed && '저장 전'}
                    {changed && copied && ' · '}
                    {copied && copied + ' 복사됨 · 우클릭으로 붙여넣기'}
                </span>
            )}
            {!preview && (
                <>
                    <div className="home-tool-group" role="group" aria-label="실행 기록">
                        <button type="button" disabled={!undo || saving} onClick={undo}>
                            되돌리기
                        </button>
                        <button type="button" disabled={!redo || saving} onClick={redo}>
                            다시 실행
                        </button>
                        <button
                            type="button"
                            className="layout-reset"
                            aria-haspopup="dialog"
                            disabled={saving}
                            onClick={() => setResetOpen(true)}
                        >
                            초기 설정
                        </button>
                    </div>
                    <div
                        className="home-tool-group layout-tools"
                        role="group"
                        aria-label="배치 방식"
                    >
                        <button
                            type="button"
                            className="margin-toggle"
                            aria-expanded={layoutOpen}
                            disabled={saving}
                            onClick={toggleLayout}
                        >
                            배치 설정
                        </button>
                        {layoutOpen && free && (
                            <button
                                type="button"
                                className="range-toggle"
                                disabled={saving}
                                onClick={expand}
                                aria-pressed={!!layout[0].position.wide}
                            >
                                {layout[0].position.wide ? '기본 폭으로' : '배치 폭 확장'}
                            </button>
                        )}
                        {layoutOpen && (
                            <button
                                type="button"
                                className={free ? 'grid-mode' : 'free-mode'}
                                onClick={switchLayout}
                                disabled={saving}
                            >
                                {free ? '자동 정렬' : '자유 배치'}
                            </button>
                        )}
                    </div>
                    <div className="home-tool-group" role="group" aria-label="영역 관리">
                        {extra}
                        {layout.some((r) => r.hidden) && (
                            <select
                                className="region-restore"
                                aria-label="숨긴 영역 복원"
                                value=""
                                disabled={saving}
                                onChange={(event) => onRestore(event.target.value)}
                            >
                                <option value="" disabled>
                                    숨긴 영역 복원
                                </option>
                                {layout
                                    .filter((r) => r.hidden)
                                    .map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {regionName(r)}
                                        </option>
                                    ))}
                            </select>
                        )}
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => setLibraryOpen(true)}
                        >
                            배치 보관함
                        </button>
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            disabled={saving}
                            onClick={openPopups}
                        >
                            팝업창
                        </button>
                        <button type="button" onClick={() => add()} disabled={!add || saving}>
                            {add ? '＋ 영역 추가' : `추가 영역 ${maxCustomSections}개 사용 중`}
                        </button>
                    </div>
                </>
            )}
            <div className="home-tool-group" role="group" aria-label="변경 및 저장">
                {!preview && (
                    <button
                        type="button"
                        disabled={!changed || saving}
                        onClick={() => {
                            revert();
                            setError('');
                        }}
                    >
                        변경 취소
                    </button>
                )}
                <button type="button" disabled={saving} onClick={() => setPreview(!preview)}>
                    {preview ? '편집으로 돌아가기' : '미리보기'}
                </button>
                <button
                    type="button"
                    ref={saveButton}
                    className="publish-layout"
                    disabled={!changed || saving}
                    onClick={save}
                >
                    {saving ? '저장 중…' : '배치 저장'}
                </button>
            </div>
            {resetOpen && <ResetLayout apply={onReset} close={() => setResetOpen(false)} />}
            {libraryOpen && (
                <EditorLibrary
                    archive={library}
                    layout={layout}
                    margins={margins}
                    apply={applyTemplate}
                    disabledReason={(entry) =>
                        entry.boxes && !add ? '추가할 수 있는 자유 영역이 없습니다.' : ''
                    }
                    close={() => setLibraryOpen(false)}
                />
            )}
            {children}
            {error && <div role="alert">{error}</div>}
        </div>
    );
}
