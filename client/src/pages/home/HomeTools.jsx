import EditorLibrary from '../../shared/EditorLibrary';
import { editorCommand, listenEditorSave } from '../../shared/editor-keys.mjs';
import { useEffect, useRef, useState } from 'react';
import { maxCustomSections } from '../../../../shared/home-sections.mjs';
import useEditingGuard from '../../shared/page-editor/useEditingGuard';
import { api } from '../../shared/api';
import { regionName, homeRequest } from './regions.mjs';

// 영역 설정과 순서 변경은 같은 메인 페이지 버전을 사용한다.
export async function saveSections(sections, revision) {
    const result = await api('PUT', '/pages/home-sections', homeRequest(sections, revision));
    return { sections: JSON.parse(result.content), revision: result.revision };
}

export function HomeTools({
    sections,
    revision,
    changed,
    add,
    layout,
    loadLayout,
    preview,
    setPreview,
    revert,
    saved,
    saving,
    setSaving,
    free,
    switchLayout,
    undo,
    redo,
    expand,
    command,
    copied,
    children,
}) {
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [error, setError] = useState('');
    useEditingGuard(changed, saving);

    useEffect(() => {
        function shortcut(event) {
            if (
                event.defaultPrevented ||
                libraryOpen ||
                saving ||
                document.querySelector('[data-moving]')
            )
                return;
            const action = editorCommand(event);
            if (!action || preview || action === 'save') return;
            event.preventDefault();
            if (action === 'undo') return undo?.();
            if (action === 'redo') return redo?.();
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
            loadLayout(entry.layout);
        } else add(entry.boxes);
        setError('');
        setLibraryOpen(false);
    }

    async function save() {
        if (saving || !changed) return;
        setError('');
        setSaving(true);
        try {
            saved(await saveSections(sections, revision));
        } catch (reason) {
            setError(reason.message);
        } finally {
            setSaving(false);
        }
    }
    return (
        <div className="home-tools" aria-label="메인 페이지 편집" role="group">
            <strong>{preview ? '미리보기' : '페이지 편집'}</strong>
            <span>
                {changed && !preview && '저장 전 · '}
                {preview
                    ? '링크 이동은 잠시 멈춥니다.'
                    : free
                      ? copied
                          ? copied + ' 복사됨 · 우클릭으로 붙여넣기'
                          : '영역을 끌어 이동 · 테두리로 크기 조절 · 우클릭 메뉴'
                      : '영역을 끌어 순서 변경 · 배치에서 크기 조절'}
            </span>
            {!preview && (
                <>
                    <button type="button" disabled={!undo || saving} onClick={undo}>
                        되돌리기
                    </button>
                    <button type="button" disabled={!redo || saving} onClick={redo}>
                        다시 실행
                    </button>
                    {free && (
                        <button
                            type="button"
                            className="range-toggle"
                            disabled={saving}
                            onClick={expand}
                            aria-pressed={!!layout[0].position.wide}
                        >
                            {layout[0].position.wide ? '기본 폭으로' : '좌우 여백 사용'}
                        </button>
                    )}
                    {layout.some((r) => r.hidden) && (
                        <select
                            className="region-restore"
                            aria-label="숨긴 영역 복원"
                            value=""
                            onChange={(event) => {
                                const id = event.target.value;
                                loadLayout(
                                    layout.map((item) => {
                                        if (item.id !== id) return item;
                                        const { hidden, ...visible } = item;
                                        return visible;
                                    }),
                                );
                            }}
                        >
                            <option value="" disabled>
                                숨긴 영역 복원
                            </option>
                            {layout
                                .filter((r) => r.hidden)
                                .map((r) => (
                                    <option key={r.id} value={r.id}>
                                        {regionName(r.id)}
                                    </option>
                                ))}
                        </select>
                    )}
                    <button
                        type="button"
                        className={free ? 'grid-mode' : 'free-mode'}
                        onClick={switchLayout}
                        disabled={saving}
                    >
                        {free ? '자동 정렬' : '자유 배치'}
                    </button>
                    <button type="button" disabled={saving} onClick={() => setLibraryOpen(true)}>
                        배치 보관함
                    </button>
                    <button type="button" onClick={() => add()} disabled={!add || saving}>
                        {add ? '＋ 영역 추가' : `추가 영역 ${maxCustomSections}개 사용 중`}
                    </button>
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
                </>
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
            {libraryOpen && (
                <EditorLibrary
                    layout={layout}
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
