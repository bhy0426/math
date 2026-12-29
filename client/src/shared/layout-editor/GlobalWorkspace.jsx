import { regionScale, maxRegionTop, maxSectionHeight } from '../../../../shared/region-layout.mjs';
import { canvasHeight, canvasWidth } from '../../../../shared/banner-layout.mjs';
import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { globalLayout } from '../../../../shared/page-layouts.mjs';
import { screens, studyDefaults, blockDefaults } from '../../../../shared/site-objects.mjs';
import { usePagedResource } from '../hooks';
import { api } from '../api';
import { layoutPath, layoutRequest } from './layout-document.mjs';
import './global-workspace.css';
import { useEditorMenu } from '../EditorMenu';
import GlobalCommands from './GlobalCommands';

const Dialog = lazy(() => import('./GlobalEditor'));
const paths = {
    home: '/',
    academy: '/info',
    teacher: '/info/teacher',
    qna: '/info/qna',
    courses: '/courses',
    boards: '/boards',
    user: '/user',
    notifications: '/notifications',
    login: '/login',
    register: '/register',
    reset: '/reset',
    search: '/?q=수학',
};
function CoursePicker({ course, disabled }) {
    const nav = useNavigate();
    const data = usePagedResource(course ? '/courses/' + course + '/lectures' : '/courses');
    const rows = course ? data.data?.lectures : data.data?.courses;
    const label = course ? '강의 선택' : '강좌 선택';
    return (
        <>
            <select
                value=""
                disabled={disabled || !rows?.length}
                aria-label={label}
                onChange={(e) =>
                    nav(
                        (course ? '/courses/' + course + '/lectures/' : '/courses/') +
                            e.target.value,
                    )
                }
            >
                <option value="" disabled>
                    {label}
                </option>
                {rows?.map((row) => (
                    <option key={row.id} value={row.id}>
                        {row.title}
                    </option>
                ))}
            </select>
            {data.page > 1 && (
                <button onClick={() => data.changePage(data.page - 1)}>이전 목록</button>
            )}
            {data.hasNext && (
                <button onClick={() => data.changePage(data.page + 1)}>다음 목록</button>
            )}
        </>
    );
}
function itemsOf(objects) {
    return [
        { id: 'study', name: '학습 메뉴', ...(objects?.study ?? studyDefaults) },
        ...(objects?.blocks ?? []),
    ];
}
function updatePlacement(objects, id, patch) {
    if (id === 'study')
        return { ...objects, study: { ...(objects?.study ?? studyDefaults), ...patch } };
    return {
        ...objects,
        blocks: objects.blocks.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    };
}
export function useGlobalWorkspace(site, screen, owner) {
    const plane = useRef(null);
    const gestureRef = useRef(null);
    const [base, setBase] = useState(null);
    const [history, setHistory] = useState([]);
    const [future, setFuture] = useState([]);
    const menu = useEditorMenu();
    const commandOwner = useRef('global');
    const [clipboard, copy] = useState(null);
    const [tools, setTools] = useState(null);
    const [pageState, report] = useState(null);
    const [dialog, open] = useState(null);
    const [saving, setSaving] = useState(false);
    const [notice, notify] = useState('');
    const [choice, choose] = useState({});
    const active = !!owner && base?.owner === owner;
    const sections = history.at(-1) ?? base?.sections;
    const dirty = active && history.length > 0;
    const objects = sections?.objects;
    const items = itemsOf(objects).filter((item) => item.pages.includes(screen));
    const current = choice.screen === screen && items.find((i) => i.id === choice.id);
    const item = current || items[0];
    const selected = item?.id;
    const custom = !!item?.positions?.[screen];
    const local = current ? choice.local : custom;
    const blocked = pageState?.blocked || saving;
    function select(id, scope) {
        if (id === selected && scope === undefined) return;
        choose({
            id,
            screen,
            local: scope ?? !!items.find((i) => i.id === id)?.positions?.[screen],
        });
    }
    function change(next, gesture) {
        notify('');
        setFuture([]);
        const continuing = gesture && gestureRef.current === gesture;
        gestureRef.current = gesture;
        setHistory((prev) => [...(continuing ? prev.slice(0, -1) : prev.slice(-29)), next]);
    }
    function insert(source, point) {
        const blocks = objects?.blocks ?? [];
        if (!source || blocks.length >= 8 || !screens[screen] || blocked) return;
        commandOwner.current = 'global';
        const id = 'block-' + crypto.randomUUID();
        const place = { ...source.place };
        if (point && plane.current) {
            const rect = plane.current.getBoundingClientRect();
            const width = place.slot === 'free' ? place.width : place.width * 100;
            const height =
                place.height ??
                Math.max(
                    48,
                    Math.min(
                        maxSectionHeight,
                        Math.round(
                            (((rect.width * width) / regionScale) * canvasHeight) / canvasWidth,
                        ),
                    ),
                );
            const x = Math.round(((point.x - rect.left) * regionScale) / rect.width);
            const y = Math.round(point.y - rect.top);
            delete place.top;
            Object.assign(place, {
                slot: 'free',
                width,
                height,
                x: Math.max(0, Math.min(regionScale - width, x)),
                y: Math.max(0, Math.min(maxRegionTop, y)),
            });
        } else if (place.slot === 'free') place.y = Math.min(maxRegionTop, place.y + 24);
        else place.top = Math.min(600, place.top + 24);
        const fresh = {
            ...source,
            id,
            place,
            pages: [screen],
            name: source.name.slice(0, 25) + ' 복사본',
        };
        delete fresh.positions;
        change({ ...sections, objects: { ...objects, blocks: [...blocks, fresh] } });
        select(id, false);
    }
    function surface(kind, patch, gesture) {
        const value = { ...objects?.[kind], ...patch };
        for (const key in value) if (value[key] === undefined) delete value[key];
        change({ ...sections, objects: { ...objects, [kind]: value } }, gesture);
    }
    function place(id, pos) {
        const target = items.find((i) => i.id === id);
        if (!target || blocked) return;
        const positions = { ...target.positions };
        const separate = id === selected ? local : !!positions[screen];
        if (!pos) delete positions[screen];
        else if (separate) positions[screen] = pos;
        const patch = pos && !separate ? { place: pos } : { positions };
        change({ ...sections, objects: updatePlacement(objects, id, patch) });
        if (!pos) select(id, false);
    }
    function edit(id) {
        const block = objects?.blocks?.some((b) => b.id === id);
        open({ kind: block ? 'blocks' : id, id: block || id === 'study' ? id : null });
    }
    async function save() {
        if (!dirty || blocked) return;
        setSaving(true);
        try {
            const body = layoutRequest(globalLayout, sections, base.revision);
            const result = await api('PUT', layoutPath(globalLayout), body);
            setBase({ owner, sections: JSON.parse(result.content), revision: result.revision });
            setHistory([]);
            setFuture([]);
            menu.close();
            site.reload();
            choose({});
            notify('전역 배치를 저장했습니다.');
        } catch (error) {
            if (error.status === 409) site.reload();
            notify(
                error.status === 409
                    ? '다른 변경이 있습니다. 전역 편집을 종료한 뒤 다시 열어 주세요.'
                    : error.message,
            );
        } finally {
            setSaving(false);
        }
    }
    function exit() {
        if (blocked) return;
        if (
            (dirty || pageState?.dirty) &&
            !confirm('저장하지 않은 배치를 버리고 전역 편집을 종료할까요?')
        )
            return;
        setBase(null);
        copy(null);
        commandOwner.current = 'global';
        setHistory([]);
        setFuture([]);
        menu.close();
        open(null);
        choose({});
        notify('');
    }
    useEffect(() => {
        if (!dirty && !saving) return;
        function unload(e) {
            e.preventDefault();
            e.returnValue = '';
        }
        function leave(e) {
            if (
                e.target.closest('[data-leaves-page]') &&
                (saving || !confirm('전역 변경을 저장하지 않고 나갈까요?'))
            ) {
                e.preventDefault();
                e.stopPropagation();
            }
        }
        window.addEventListener('beforeunload', unload);
        document.addEventListener('click', leave, true);
        return () => {
            window.removeEventListener('beforeunload', unload);
            document.removeEventListener('click', leave, true);
        };
    }, [dirty, saving]);
    useEffect(() => {
        setBase(null);
        copy(null);
        commandOwner.current = 'global';
        setHistory([]);
        setFuture([]);
        menu.close();
        open(null);
        choose({});
        notify('');
    }, [owner]);
    if (!active) return { start: () => setBase({ ...site.data, owner }) };
    // 개별 좌표가 있는 페이지에서도 공통 배치를 확인할 수 있다. 저장된 개별 좌표는 건드리지 않는다.
    const display =
        custom && !local
            ? updatePlacement(objects, selected, {
                  positions: { ...item.positions, [screen]: item.place },
              })
            : objects;
    return {
        active,
        screen,
        plane,
        display,
        sections,
        interactive: !blocked && !dialog,
        clipboard,
        copy,
        insert,
        owner: commandOwner,
        pasteBlock:
            clipboard && !blocked && (objects?.blocks?.length ?? 0) < 8
                ? (point) => insert(clipboard, point)
                : null,
        tools,
        setTools,
        report,
        selected,
        select,
        place,
        surface,
        edit,
        item,
        items,
        custom,
        local,
        dialog,
        open,
        dirty,
        blocked,
        saving,
        notice,
        save,
        exit,
        menu,
        change,
        undo: dirty
            ? () => {
                  setFuture((f) => [...f, sections]);
                  setHistory((h) => h.slice(0, -1));
                  notify('');
                  choose({});
              }
            : null,
        redo: future.length
            ? () => {
                  setHistory((h) => [...h, future.at(-1)]);
                  setFuture((f) => f.slice(0, -1));
                  notify('');
                  choose({});
              }
            : null,
        apply: (next, id) => {
            change(next);
            open(null);
            choose({
                id,
                screen,
                local: !!itemsOf(next.objects).find((i) => i.id === id)?.positions?.[screen],
            });
        },
    };
}

export function GlobalBar({ workspace: w }) {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { screen, items, item, selected, local, custom, blocked } = w;
    const course = pathname.match(/^\/courses\/(\d+)/)?.[1];
    return (
        <>
            <GlobalCommands workspace={w} />
            <div className="site-wrap global-bar" data-editor-shortcuts="">
                <div>
                    <strong>전역 편집</strong>
                    <select
                        aria-label="편집할 페이지"
                        value={screen}
                        disabled={blocked}
                        onChange={(e) => navigate(paths[e.target.value])}
                    >
                        {!paths[screen] && (
                            <option value={screen}>{screens[screen] || '현재 페이지'}</option>
                        )}
                        {Object.entries(paths).map(([id]) => (
                            <option key={id} value={id}>
                                {screens[id]}
                            </option>
                        ))}
                    </select>
                    {['courses', 'course', 'lecture'].includes(screen) && (
                        <CoursePicker course={course} disabled={blocked} />
                    )}
                    <button disabled={blocked} onClick={() => w.edit('brand')}>
                        헤더
                    </button>
                    <button disabled={blocked} onClick={() => w.edit('footer')}>
                        푸터
                    </button>
                    <button disabled={blocked} onClick={() => w.edit('study')}>
                        학습 메뉴
                    </button>
                    <button disabled={blocked || !screens[screen]} onClick={() => w.edit('blocks')}>
                        공유 객체 관리
                    </button>
                    <span className="global-space" />
                    <button disabled={blocked || !w.dirty} onClick={w.undo}>
                        전역 되돌리기
                    </button>
                    <button disabled={blocked || !w.redo} onClick={w.redo}>
                        전역 다시 실행
                    </button>
                    <button disabled={blocked} onClick={w.exit}>
                        전역 편집 종료
                    </button>
                    <button className="primary" disabled={blocked || !w.dirty} onClick={w.save}>
                        {w.saving ? '저장 중' : '전역 저장'}
                    </button>
                </div>
                {item && (
                    <div>
                        <select
                            aria-label="전역 객체"
                            value={selected}
                            disabled={blocked}
                            onChange={(e) => {
                                const id = e.target.value;
                                w.select(id);
                                requestAnimationFrame(() =>
                                    document
                                        .querySelector('[data-shared-id="' + CSS.escape(id) + '"]')
                                        ?.focus({ preventScroll: true }),
                                );
                            }}
                        >
                            {items.map((i) => (
                                <option key={i.id} value={i.id}>
                                    {i.name}
                                </option>
                            ))}
                        </select>
                        <button
                            disabled={blocked}
                            aria-pressed={!local}
                            onClick={() => w.select(selected, false)}
                        >
                            공통 위치
                        </button>
                        <button
                            disabled={blocked}
                            aria-pressed={local}
                            onClick={() => w.select(selected, true)}
                        >
                            이 페이지만
                        </button>
                        {custom && (
                            <button disabled={blocked} onClick={() => w.place(selected, null)}>
                                공통 위치로 복원
                            </button>
                        )}
                        <button disabled={blocked} onClick={() => w.edit(selected)}>
                            객체 편집
                        </button>
                        <button
                            disabled={blocked}
                            onClick={() =>
                                w.place(
                                    selected,
                                    (selected === 'study' ? studyDefaults : blockDefaults).place,
                                )
                            }
                        >
                            기본 위치
                        </button>
                        <small>
                            {custom && !local
                                ? '공통 위치 미리보기 · 이 페이지의 개별 위치는 유지됩니다.'
                                : local
                                  ? '이 페이지의 위치와 크기만 변경됩니다.'
                                  : '공통 위치를 쓰는 페이지에 함께 반영됩니다.'}
                        </small>
                    </div>
                )}
                {w.notice && <small role="status">{w.notice}</small>}
            </div>
            <div className="site-wrap global-page-tools" ref={w.setTools} />
            {w.dialog && (
                <Suspense fallback={null}>
                    <Dialog
                        base={{ sections: w.sections }}
                        screen={screen}
                        initial={w.dialog}
                        close={() => w.open(null)}
                        apply={w.apply}
                    />
                </Suspense>
            )}
        </>
    );
}
