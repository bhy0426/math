import { useEffect, useRef, useState } from 'react';
import { useLayoutConfig } from './useLayoutState';
import CanvasStudio from '../canvas-editor/CanvasStudio';
import { listenEditorSave } from '../editor-keys.mjs';
import { FrameOptions } from './RegionTools';
import { replaceRegion } from './regions.mjs';
import useEditingGuard from '../page-editor/useEditingGuard';
import './region-editor.css';

// 하나의 영역만 열고 화면에서 바로 확인한다. 저장하기 전까지 다른 방문자에게는 공개하지 않는다.
export default function RegionEditor({
    renderStudio,
    renderOptions,
    previewNote,
    item,
    layoutChanged,
    label,
    original,
    sections,
    saving,
    onSave,
    onChange,
    slide = 0,
    previewSlide,
    setPreviewSlide,
    onClose,
}) {
    const { defaultLayout, validate } = useLayoutConfig();
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const changed = JSON.stringify(original) !== JSON.stringify(sections);
    const busy = saving || uploading;
    const empty = item.boxes?.length === 0;
    const saveButton = useRef(null);
    useEffect(() => listenEditorSave(saveButton), []);
    useEditingGuard(changed, busy);
    function changeRegion(next) {
        onChange(replaceRegion(sections, next, defaultLayout));
    }

    function startPreview() {
        try {
            validate(sections);
            setError('');
            setPreviewSlide(slide);
            requestAnimationFrame(() =>
                document.getElementById(item.id)?.scrollIntoView({ block: 'nearest' }),
            );
        } catch (reason) {
            setError(reason.message);
        }
    }

    async function save(event) {
        event.preventDefault();
        if (busy || !changed || empty) return;
        setError('');
        try {
            await onSave();
        } catch (reason) {
            setError(reason.message);
        }
    }

    if (previewSlide !== null) {
        return (
            <div className="section-editor editor-caption">
                <strong className="admin-caption">관리자 · {label} 미리보기</strong>
                <span>
                    {previewNote}
                    미리보기 중에는 링크로 이동하지 않습니다.
                </span>
                <button type="button" onClick={() => setPreviewSlide(null)}>
                    편집으로 돌아가기
                </button>
            </div>
        );
    }

    return (
        <>
            {item.boxes && (
                <CanvasStudio
                    boxes={item.boxes}
                    busy={busy}
                    setUploading={setUploading}
                    onChange={(boxes) => changeRegion({ ...item, boxes })}
                />
            )}
            {renderStudio?.({ busy, setUploading })}
            <form className="section-editor" aria-label={label + ' 수정'} onSubmit={save}>
                <fieldset disabled={busy}>
                    <div className="editor-caption">
                        <strong className="admin-caption">관리자 · {label} 수정 중</strong>
                        <span>
                            {item.source && '사본만 수정합니다. '}
                            {layoutChanged && '변경한 배치도 함께 저장됩니다. '}
                            {item.audience === 'groups'
                                ? '선택한 그룹에 표시됩니다.'
                                : item.audience === 'members'
                                  ? '로그인 회원에게 표시됩니다.'
                                  : '모든 방문자에게 표시됩니다.'}
                        </span>
                        <button type="button" disabled={empty} onClick={startPreview}>
                            미리보기
                        </button>
                    </div>
                    <FrameOptions item={item} change={changeRegion} />
                    {renderOptions?.({ setUploading })}
                    {empty && (
                        <p role="status">
                            글이나 사진을 하나 이상 추가하면 미리 보고 저장할 수 있습니다.
                        </p>
                    )}
                    {error && <p role="alert">{error}</p>}
                    <div className="editor-actions">
                        <button type="button" onClick={() => onClose(null)}>
                            취소
                        </button>
                        <button ref={saveButton} type="submit" disabled={!changed || empty}>
                            {saving ? '저장 중…' : '저장'}
                        </button>
                    </div>
                </fieldset>
            </form>
        </>
    );
}
