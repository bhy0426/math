import { useEffect, useRef, useState } from 'react';
import { listLimits, textLimits, validateSections } from '../../../../shared/home-sections.mjs';
import CanvasStudio from '../../shared/canvas-editor/CanvasStudio';
import { listenEditorSave } from '../../shared/editor-keys.mjs';
import { FrameOptions } from './RegionTools';
import { replaceRegion } from './regions.mjs';
import { saveSections } from './HomeTools';
import useEditingGuard from '../../shared/page-editor/useEditingGuard';
import BannerStudio from './BannerStudio';
import BannerFields from './BannerFields';
import './editor.css';

// 하나의 영역만 열고 화면에서 바로 확인한다. 저장하기 전까지 다른 방문자에게는 공개하지 않는다.
export default function SectionEditor({
    area,
    item,
    layoutChanged,
    label,
    original,
    sections,
    onChange,
    slide,
    setSlide,
    previewSlide,
    setPreviewSlide,
    onClose,
}) {
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const changed = JSON.stringify(original.sections) !== JSON.stringify(sections);
    const busy = saving || uploading;
    const empty = item.boxes?.length === 0;
    const saveButton = useRef(null);
    useEffect(() => listenEditorSave(saveButton), []);
    useEditingGuard(changed, busy);
    const fields = item.data ?? sections;
    const value = fields[area];
    function setFields(next) {
        if (item.data) changeRegion({ ...item, data: next });
        else onChange(next);
    }
    function update(next) {
        setFields({ ...fields, [area]: next });
    }
    function changeRegion(next) {
        onChange(replaceRegion(sections, next));
    }

    function startPreview() {
        try {
            validateSections(sections);
            setError('');
            setPreviewSlide(area === 'banners' ? slide : 0);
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
        setSaving(true);
        setError('');
        try {
            onClose(await saveSections(sections, original.revision));
        } catch (reason) {
            setError(reason.message);
        } finally {
            setSaving(false);
        }
    }

    if (previewSlide !== null) {
        const banner = fields.banners?.[previewSlide];
        const timed = fields.autoPlay && fields.banners.length > 1 && banner.autoAdvance;
        return (
            <div className="section-editor editor-caption">
                <strong className="admin-caption">관리자 · {label} 미리보기</strong>
                <span>
                    {area === 'banners' && (
                        <>
                            {previewSlide + 1} / {fields.banners.length} ·{' '}
                            {timed ? '표시 시간 ' + banner.seconds + '초' : '자동 전환 없음'} ·{' '}
                        </>
                    )}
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
            {area === 'banners' && (
                <BannerStudio
                    key={slide + '-' + value.length}
                    item={value[slide]}
                    busy={busy}
                    setUploading={setUploading}
                    update={(next) => update(value.map((item, i) => (i === slide ? next : item)))}
                />
            )}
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
                    {item.boxes ? null : area === 'banners' ? (
                        <BannerFields
                            sections={fields}
                            onChange={setFields}
                            setUploading={setUploading}
                            slide={slide}
                            setSlide={setSlide}
                        />
                    ) : area === 'shortcuts' ? (
                        <ShortcutFields items={value} update={update} />
                    ) : (
                        <div className="list-options">
                            <label>
                                목록 제목
                                <input
                                    required
                                    maxLength={textLimits.listTitle}
                                    value={value.title}
                                    onChange={(e) => update({ ...value, title: e.target.value })}
                                />
                            </label>
                            <label>
                                표시 개수
                                <select
                                    value={value.limit}
                                    onChange={(e) =>
                                        update({ ...value, limit: Number(e.target.value) })
                                    }
                                >
                                    {Array.from({ length: listLimits[area] }, (_, i) => (
                                        <option value={i + 1} key={i}>
                                            {i + 1}개
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    )}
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

function ShortcutFields({ items, update }) {
    function move(index, step) {
        const next = items.slice();
        next.splice(index + step, 0, ...next.splice(index, 1));
        update(next);
    }
    return (
        <div className="shortcut-options">
            {items.map((link, index) => {
                function change(patch) {
                    update(items.map((item) => (item === link ? { ...item, ...patch } : item)));
                }
                return (
                    <div key={link.to}>
                        <b>{index + 1}.</b>
                        <label>
                            메뉴 이름
                            <input
                                required
                                value={link.label}
                                maxLength={textLimits.shortcutLabel}
                                onChange={(e) => change({ label: e.target.value })}
                            />
                        </label>
                        <label>
                            설명
                            <input
                                value={link.text}
                                maxLength={textLimits.shortcutText}
                                onChange={(e) => change({ text: e.target.value })}
                            />
                        </label>
                        <button
                            type="button"
                            aria-label={link.label + ' 앞으로'}
                            disabled={!index}
                            onClick={() => move(index, -1)}
                        >
                            ↑
                        </button>
                        <button
                            type="button"
                            aria-label={link.label + ' 뒤로'}
                            disabled={index === items.length - 1}
                            onClick={() => move(index, 1)}
                        >
                            ↓
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
