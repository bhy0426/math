import EditorLibrary from '../../shared/EditorLibrary';
import { useState } from 'react';
import { maxCustomSections } from '../../../../shared/home-sections.mjs';
import useEditingGuard from '../../shared/page-editor/useEditingGuard';
import { api } from '../../shared/api';
import { homeRequest } from './regions.mjs';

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
    children,
}) {
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [error, setError] = useState('');
    useEditingGuard(changed, saving);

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
                      ? '자유 배치 · 번호가 클수록 앞에 표시'
                      : '왼쪽 손잡이로 이동 · 오른쪽 아래에서 크기 조절'}
            </span>
            {!preview && (
                <>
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
