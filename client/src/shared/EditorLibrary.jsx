import { backgroundBox } from './canvas-editor/BackgroundObject';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    defaultArchive,
    libraryTitle,
    libraryLimits,
    validateLibrary,
} from '../../../shared/editor-library.mjs';
import { api } from './api';
import { useResource } from './hooks';
import CanvasView from './canvas-editor/CanvasView';
import './editor-library.css';

// 보관함은 공개 페이지와 별도 버전으로 저장한다. 사용을 눌러야 편집 중인 화면에 복사된다.
export function useLibrary(archive) {
    const endpoint = '/pages/' + encodeURIComponent(archive.slug);
    const { data, error, reload } = useResource(endpoint + '/edit');
    const [saved, setSaved] = useState(null);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const page = saved ?? data;
    const library = page && JSON.parse(page.content);

    async function store(next, success) {
        if (busy || !page) return false;
        setBusy(true);
        try {
            const result = await api('PUT', endpoint, {
                title: libraryTitle,
                content: JSON.stringify(validateLibrary(next, archive.schema)),
                status: 'private',
                revision: page.revision,
            });
            setSaved(result);
            setMessage(success);
            return true;
        } catch (reason) {
            if (reason.status === 409) {
                setSaved(null);
                reload();
                setMessage('보관함이 변경되어 다시 불러왔습니다. 목록을 확인하고 다시 저장하세요.');
            } else setMessage(reason.message);
            return false;
        } finally {
            setBusy(false);
        }
    }
    return { library, busy, message: error || message, store, reload };
}

export default function EditorLibrary({
    archive,
    layout,
    margins,
    boxes,
    selected,
    banner,
    paper,
    apply,
    disabledReason,
    close,
}) {
    const dialog = useRef(null);
    const { library, busy, message, store, reload } = useLibrary(layout ? archive : defaultArchive);
    const [kind, setKind] = useState(layout ? 'layouts' : 'frames');
    const [onlySelected, setOnlySelected] = useState(false);
    const [name, setName] = useState('');
    const layouts = kind === 'layouts';
    const label = layouts ? '배치' : '프레임';
    const list = library?.[kind] || [];
    const full = banner && !onlySelected;
    const draft = boxes && !onlySelected && boxes.length === 0 && !paper;
    const items = boxes?.flatMap((box, i) => {
        if (onlySelected && !selected.includes(i)) return [];
        if (box.kind === 'button')
            return full
                ? [
                      {
                          ...box,
                          kind: 'text',
                          link:
                              box.link === undefined && banner.to
                                  ? { to: banner.to, newTab: banner.newTab ?? false }
                                  : box.link,
                      },
                  ]
                : [];
        return [box];
    });
    if (
        items &&
        !onlySelected &&
        paper &&
        !items.some((b) => b.layer) &&
        ((paper.image && paper.image !== 'none') ||
            (paper.color && paper.color !== 'transparent')) &&
        items.length < 16
    )
        items.unshift(backgroundBox(paper));
    const current = layouts
        ? { layout, ...(margins && { margins }) }
        : { boxes: items, ...(full && { banner }), ...(draft && { draft: true }) };
    useEffect(() => {
        const modal = dialog.current;
        modal.showModal();
        return () => modal.close();
    }, []);

    async function save() {
        const title = name.trim();
        if (!title || busy) return;
        const existing = list.some((entry) => entry.name === title);
        if (existing && !window.confirm('보관함의 ‘' + title + '’을 현재 내용으로 바꿀까요?'))
            return;
        const rest = list.filter((entry) => entry.name !== title);
        const next = [{ name: title, ...current }, ...rest];
        if (await store({ ...library, [kind]: next }, '‘' + title + '’을 보관함에 저장했습니다.'))
            setName('');
    }

    function remove(entry) {
        if (
            window.confirm(
                '보관함에서 ‘' + entry.name + '’을 삭제할까요? 이미 사용한 곳은 유지됩니다.',
            )
        )
            store(
                { ...library, [kind]: list.filter((item) => item !== entry) },
                '보관함에서 삭제했습니다.',
            );
    }

    return createPortal(
        <dialog
            ref={dialog}
            className="editor-library"
            aria-label="편집 보관함"
            onCancel={(event) => {
                event.preventDefault();
                if (!busy) close();
            }}
            onKeyDown={(event) => event.stopPropagation()}
        >
            <header>
                <strong>{layout ? '배치 보관함' : '프레임 보관함'}</strong>
                <button type="button" disabled={busy} onClick={close}>
                    닫기
                </button>
            </header>
            <fieldset disabled={busy}>
                {layout && (
                    <div className="library-tabs">
                        <button
                            type="button"
                            aria-pressed={layouts}
                            onClick={() => setKind('layouts')}
                        >
                            저장한 배치
                        </button>
                        <button
                            type="button"
                            aria-pressed={!layouts}
                            onClick={() => setKind('frames')}
                        >
                            저장한 프레임
                        </button>
                    </div>
                )}
                <p>
                    {layouts
                        ? '영역 위치·크기·순서와 자유 영역을 보관합니다. 기존 배너와 강좌, 공지 내용은 유지됩니다.'
                        : boxes
                          ? full
                              ? '배경과 필수 버튼, 전환 시간, 링크까지 한 장으로 보관합니다.'
                              : draft
                                ? '빈 프레임은 보관함에만 저장됩니다.'
                                : '새로 만든 객체와 배경을 보관합니다. 원래 화면의 기능은 유지됩니다.'
                          : '저장한 글과 사진으로 새 영역을 만듭니다. 기존 영역은 유지됩니다.'}
                </p>
                {(layouts || boxes) && (
                    <>
                        {boxes && (
                            <label>
                                <input
                                    type="checkbox"
                                    checked={onlySelected}
                                    onChange={(event) => setOnlySelected(event.target.checked)}
                                />{' '}
                                선택한 상자만 저장
                            </label>
                        )}
                        <div className="library-save">
                            <input
                                type="text"
                                aria-label="이름"
                                maxLength={30}
                                placeholder={label + ' 이름'}
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                            />
                            <button
                                type="button"
                                disabled={
                                    !library || !name.trim() || (!draft && items?.length === 0)
                                }
                                onClick={save}
                            >
                                {draft ? '빈 프레임' : label} 저장
                            </button>
                        </div>
                        {!draft && items?.length === 0 && <p>저장할 글 또는 사진을 선택하세요.</p>}
                    </>
                )}
                <div role="status">{message || (!library && '보관함을 불러오는 중…')}</div>
                {library ? (
                    <>
                        <div className="library-count">
                            원장 공유 · {list.length} / {libraryLimits[kind]}
                        </div>
                        {!list.length && <p>저장한 {label}이 없습니다.</p>}
                        <ul>
                            {list.map((entry) => {
                                const reason = disabledReason(entry);
                                return (
                                    <li key={entry.name}>
                                        {entry.boxes && (
                                            <div className="library-sample" aria-hidden="true">
                                                <CanvasView boxes={entry.boxes} preview />
                                            </div>
                                        )}
                                        <div className="library-name">
                                            <strong>{entry.name}</strong>
                                            <small>
                                                {entry.layout
                                                    ? '영역 ' +
                                                      entry.layout.length +
                                                      '개 · ' +
                                                      (entry.layout[0].position
                                                          ? '자유 배치'
                                                          : '자동 정렬')
                                                    : entry.draft
                                                      ? '빈 프레임'
                                                      : (entry.banner ? '배너 · ' : '') +
                                                        '상자 ' +
                                                        entry.boxes.length +
                                                        '개'}
                                            </small>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={!!reason}
                                            onClick={() => apply(entry)}
                                        >
                                            {layouts
                                                ? '불러오기'
                                                : layout
                                                  ? '영역 만들기'
                                                  : entry.banner && banner
                                                    ? '배너 복원'
                                                    : '추가'}
                                        </button>
                                        <button type="button" onClick={() => remove(entry)}>
                                            삭제
                                        </button>
                                        {reason && (
                                            <small className="library-reason">{reason}</small>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </>
                ) : (
                    message && (
                        <button type="button" onClick={reload}>
                            다시 시도
                        </button>
                    )
                )}
            </fieldset>
        </dialog>,
        document.body,
    );
}
