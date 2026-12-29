import { useEffect, useRef, useState } from 'react';
import { canReplaceContent } from '../../../../shared/region-layout.mjs';
import { handles, splitChanges } from '../canvas-editor/region-parts.mjs';
import { useLayoutConfig } from './useLayoutState';
import LinkFields from '../canvas-editor/LinkFields';
import { InteractionOptions } from './RegionInteraction';
import { GalleryActions } from '../canvas-editor/GalleryActions';
import { useContext } from 'react';
import CanvasStudio from '../canvas-editor/CanvasStudio';
import { listenEditorSave } from '../editor-keys.mjs';
import { FrameOptions } from './RegionTools';
import RegionBackground from './RegionBackground';
import ListStyleTools from './ListStyleTools';
import { replaceRegion } from './regions.mjs';
import useEditingGuard from '../page-editor/useEditingGuard';
import './region-editor.css';

// 하나의 영역만 열고 화면에서 바로 확인한다. 저장하기 전까지 다른 방문자에게는 공개하지 않는다.
export default function RegionEditor({
    renderStudio,
    renderOptions,
    previewNote,
    native,
    originalLabel,
    onOriginal,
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
    const source = item.source ?? item.id;
    const [place, setPlace] = useState('overlay');
    const canvas = native && (item.canvas ?? { boxes: [], placement: place });
    const overlay = canvas?.placement === 'overlay';
    const boxes = overlay
        ? [...handles(native.bases, canvas.parts), ...canvas.boxes]
        : (item.boxes ?? canvas?.boxes);
    const customized = !!canvas?.parts;
    const list = source === 'courses' || source === 'boards';
    const replaceLabel = list
        ? '목록 제목 대신'
        : source === 'profile'
          ? '강사 소개 문구 대신'
          : '기존 내용 대신';
    const saveButton = useRef(null);
    useEffect(() => listenEditorSave(saveButton), []);
    useEditingGuard(changed, busy);
    function changeRegion(next) {
        onChange(replaceRegion(sections, next, defaultLayout));
    }

    const gallery = useContext(GalleryActions);
    function updateArea(key, value) {
        const next = { ...item };
        if (value) next[key] = value;
        else delete next[key];
        changeRegion(next);
    }
    const areaTools = (
        <div className="box-link-panel area-click-tools">
            <strong>영역 전체</strong>
            <LinkFields
                area
                item={item.activation}
                update={(value) => updateArea('activation', value)}
            />
            <InteractionOptions
                value={item.interaction}
                change={(value) => updateArea('interaction', value)}
            />
        </div>
    );
    // 빈 캔버스는 문서에 넣지 않는다. 상자를 모두 지우면 원래 화면을 다시 사용한다.
    function setCanvas(boxes, placement = canvas.placement, parts = canvas.parts, history) {
        setPlace(placement);
        const { canvas: previous, ...base } = item;
        const modified = parts && Object.keys(parts).length;
        if (history) {
            if (history.paper) base.background = history.paper;
            else delete base.background;
        } else if (boxes.some((b) => b.layer)) delete base.background;
        if (base.activation?.action && source !== 'profile' && !boxes.some((b) => b.slides))
            delete base.activation;
        changeRegion(
            boxes.length || modified
                ? { ...base, canvas: { boxes, placement, ...(modified && { parts }) } }
                : base,
        );
    }
    function changeBoxes(next, history) {
        if (!canvas) {
            const updated = { ...item, boxes: next };
            if (history) {
                if (history.paper) updated.background = history.paper;
                else delete updated.background;
            } else if (next.some((b) => b.layer)) delete updated.background;
            if (updated.activation?.action && !next.some((b) => b.slides))
                delete updated.activation;
            return changeRegion(updated);
        }
        if (!overlay) return setCanvas(next, canvas.placement, canvas.parts, history);
        const { boxes, parts } = splitChanges(native.bases, next, canvas.parts);
        setCanvas(boxes, 'overlay', parts, history);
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
            {boxes && (!native || native.target) && (
                <CanvasStudio
                    key={canvas?.placement}
                    boxes={boxes}
                    overlay={overlay}
                    areaTools={areaTools}
                    paper={item.background}
                    surface={native?.target?.parentElement}
                    backgroundTools={
                        <RegionBackground
                            value={item.background}
                            surface={native?.target?.parentElement}
                            setUploading={setUploading}
                            onChange={(background) => {
                                const next = { ...item };
                                if (background) next.background = background;
                                else delete next.background;
                                changeRegion(next);
                            }}
                        />
                    }
                    onInspect={native?.setInspect}
                    target={native?.target}
                    title={canvas ? label : undefined}
                    busy={busy}
                    setUploading={setUploading}
                    onChange={changeBoxes}
                />
            )}
            {renderStudio?.({ busy, setUploading, areaTools })}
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
                                  : '페이지 접근 권한을 따릅니다.'}
                        </span>
                        <button type="button" disabled={empty} onClick={startPreview}>
                            미리보기
                        </button>
                    </div>
                    {canvas && (
                        <div className="region-canvas-settings">
                            {source === 'profile' && (
                                <>
                                    <button type="button" onClick={() => gallery.run('previous')}>
                                        이전 사진 보기
                                    </button>
                                    <button type="button" onClick={() => gallery.run('next')}>
                                        다음 사진 보기
                                    </button>
                                </>
                            )}
                            <label>
                                상자 배치
                                <select
                                    value={canvas.placement}
                                    disabled={customized}
                                    onChange={(e) => setCanvas(canvas.boxes, e.target.value)}
                                >
                                    <option value="overlay">현재 화면 위</option>
                                    {canReplaceContent(item) && (
                                        <option value="replace">{replaceLabel}</option>
                                    )}
                                    <option value="above">기존 내용 위</option>
                                    <option value="below">기존 내용 아래</option>
                                    <option value="left">기존 내용 왼쪽</option>
                                    <option value="right">기존 내용 오른쪽</option>
                                </select>
                            </label>
                            {item.canvas && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (
                                            window.confirm(
                                                '이 영역의 상자와 서식 변경을 지우고 원래 내용을 표시할까요? 저장 전에는 취소할 수 있습니다.',
                                            )
                                        )
                                            setCanvas([], 'overlay', null);
                                    }}
                                >
                                    기존 내용 복원
                                </button>
                            )}
                            {originalLabel && (
                                <button
                                    type="button"
                                    disabled={changed}
                                    title={
                                        changed
                                            ? '먼저 변경 사항을 저장하거나 취소해 주세요.'
                                            : undefined
                                    }
                                    onClick={onOriginal}
                                >
                                    {originalLabel}
                                </button>
                            )}
                            <span>
                                {overlay
                                    ? '기존 요소를 선택해 편집하거나 글과 사진을 추가하세요. 입력 양식과 실시간 목록은 유지됩니다.'
                                    : '미리보기에서 기존 내용과 함께 확인하세요.'}
                            </span>
                        </div>
                    )}
                    <FrameOptions item={item} change={changeRegion} />
                    <ListStyleTools item={item} change={changeRegion} />
                    {canvas && renderOptions ? (
                        <details className="region-source-options">
                            <summary>{list ? '목록 제목·표시 개수' : '기존 바로가기 설정'}</summary>
                            {item.canvas?.placement === 'replace' && (
                                <p>
                                    {list
                                        ? '표시 개수는 바로 반영됩니다. 원래 제목은 기존 내용을 복원하면 보입니다.'
                                        : '아래 설정은 기존 내용을 복원하면 보입니다. 지금 보이는 바로가기는 위의 상자에서 수정하세요.'}
                                </p>
                            )}
                            {renderOptions({ setUploading })}
                        </details>
                    ) : (
                        renderOptions?.({ setUploading })
                    )}
                    {empty && (
                        <p role="status">
                            빈 프레임은 보관함에 비공개로 저장할 수 있습니다. 공개하려면 객체를
                            추가하세요.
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
