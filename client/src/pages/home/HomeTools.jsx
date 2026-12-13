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
    const [error, setError] = useState('');
    useEditingGuard(changed, saving);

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
                    <button type="button" onClick={add} disabled={!add || saving}>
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
            {children}
            {error && <div role="alert">{error}</div>}
        </div>
    );
}
