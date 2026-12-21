import { useEffect, useMemo, lazy, Suspense, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { defaultLayout, defaultSections } from '../../../shared/home-sections.mjs';
import { regionOptions } from '../../../shared/region-options.mjs';
import { useAuth } from '../shared/auth';
import { PageEditSwitch, Page, canEditPage } from '../shared/components';
import CanvasView from '../shared/canvas-editor/CanvasView';
import { useResource } from '../shared/hooks';
import school from '../assets/site/school.svg';
import play from '../assets/site/play.svg';
import question from '../assets/site/qna.svg';
import news from '../assets/site/news.svg';
import Banner from './home/Banner';
import { CourseList, BoardList } from './home/HomeLists';
import { HomeTools, saveSections } from './home/HomeTools';
import useRegionMenu from './home/RegionMenu';
import useHomeLayout from './home/useHomeLayout';
import useRegionMotion from './home/useRegionMotion';
import { newPosition, place } from './home/free-position.mjs';
import FreeLayoutTools from './home/FreeLayoutTools';
import { HomeRegion } from './home/RegionTools';
import { nextRegionId, regionName, separateCopies } from './home/regions.mjs';
import './home.css';
import './home/regions.css';

const RegionTemplates = lazy(() => import('../shared/region-templates/RegionTemplates'));
const SectionEditor = lazy(() => import('./home/SectionEditor'));
const icons = { '/info': school, '/courses': play, '/info#qna': question, '/boards': news };

function Shortcuts({ links, nested }) {
    const Wrapper = nested ? 'div' : 'nav';
    return (
        <Wrapper className="home-shortcuts" aria-label={nested ? undefined : '바로가기'}>
            {links.map(({ to, label, text }) => (
                <Link key={to} to={to}>
                    <img src={icons[to]} alt="" />
                    <span>
                        <b>{label}</b>
                        <small>{text}</small>
                    </span>
                </Link>
            ))}
        </Wrapper>
    );
}

export default function HomePage() {
    const { user } = useAuth();
    const { data, error, reload } = useResource(
        user ? '/pages/home-sections' : '/pages/home-sections?preview=1',
        user?.id ?? 'guest',
    );
    const { hash, key } = useLocation();
    const [saved, setSaved] = useState(null);
    const grid = useRef(null);
    const [selection, setSelection] = useState([]);
    const [offset, showShift] = useState(null);
    function select(id, toggle = false) {
        if (!toggle) return setSelection(Array.isArray(id) ? id : id ? [id] : []);
        setSelection((prev) =>
            prev.includes(id) ? prev.filter((key) => key !== id) : [...prev, id],
        );
    }
    const [mode, setMode] = useState(false);
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState(false);
    const [introVersion, bumpIntro] = useState(0);
    const [templateTarget, setTemplateTarget] = useState(null);
    const [draft, setDraft] = useState(null);
    const [slide, setSlide] = useState(0);
    const [previewSlide, setPreviewSlide] = useState(null);
    const [notice, setNotice] = useState('');

    const current = saved ?? data;
    const editing = canEditPage(user) && mode;
    // 다른 탭에서 그룹 배정이 바뀌었다면 복귀할 때 현재 회원에게 허용된 화면을 다시 받는다.
    useEffect(() => {
        if (canEditPage(user)) return;
        function refresh() {
            if (document.visibilityState === 'visible') reload();
        }
        document.addEventListener('visibilitychange', refresh);
        return () => document.removeEventListener('visibilitychange', refresh);
    }, [user, reload]);
    const area = editing ? draft?.area : null;
    const base = current?.sections ?? defaultSections;
    const originalLayout = useMemo(
        () => separateCopies(base.layout ?? defaultLayout, base),
        [base],
    );
    const {
        layout,
        changed,
        update: push,
        clear,
        switchLayout,
        undo,
        redo,
        expand,
        margins,
        headerScroll,
        setMargins,
    } = useHomeLayout(grid, editing && !!current, originalLayout, base.margins, base.headerScroll);
    useRegionMotion(grid, layout, headerScroll, !!current && (!editing || preview));
    const sections = area
        ? draft.sections
        : changed
          ? { ...base, layout }
          : base.layout
            ? { ...base, layout: originalLayout }
            : base;
    if (changed && !area) {
        if (margins) sections.margins = margins;
        else delete sections.margins;
        if (headerScroll) sections.headerScroll = headerScroll;
        else delete sections.headerScroll;
    }
    const showingTools = editing && current && !area && !preview && !saving;
    const nextId = nextRegionId(layout);
    const free = !!layout[0].position;
    const group = layout.filter((r) => !r.hidden && selection.includes(r.id));
    const focused = group.at(-1)?.id;
    useEffect(() => {
        if (!showingTools) return;
        function outside(event) {
            if (
                event.button !== 0 ||
                event.target.closest(
                    '[data-region],.home-tools,.region-menu,dialog,.site-header :is(a,button,input)',
                )
            )
                return;
            setSelection([]);
        }
        document.addEventListener('pointerdown', outside, true);
        return () => document.removeEventListener('pointerdown', outside, true);
    }, [showingTools]);
    const actions = useRegionMenu({
        grid,
        layout,
        select,
        group,
        sections,
        edit: start,
        update,
        add: openTemplates,
        undo,
        redo,
    });
    // 안내 영역이 숨겨져도 배너 링크는 기존 원본 또는 처음 나온 사본으로 이동한다.
    useEffect(() => {
        if (editing || !hash || !current) return;
        const id = hash.slice(1);
        const target =
            layout.find((r) => !r.hidden && r.id === id) ?? layout.find((r) => r.source === id);
        if (target) document.getElementById(target.id)?.scrollIntoView();
    }, [hash, key, current, editing, layout]);

    function update(next, nextMargins, header) {
        setNotice('');
        push(separateCopies(next, base), nextMargins, header);
    }

    function revert() {
        if (changed && !window.confirm('저장하지 않은 배치 변경을 취소할까요?')) return false;
        clear();
        setNotice('');
        return true;
    }
    function toggle() {
        if (mode && !revert()) return;
        actions.reset();
        select(null);
        setPreview(false);
        setMode(!mode);
    }
    function start(id, content = sections) {
        const source = layout.find((item) => item.id === id)?.source ?? id;
        if (source === 'intro' && !changed && layout.some((r) => r.data?.from)) {
            // 분리 전 방식으로 저장한 안내 사본은 첫 편집 전에 독립 문서를 만든다.
            if (
                window.confirm(
                    '이전 학원 안내 사본을 원본과 분리하려면 배치를 먼저 저장해야 합니다. 분리해서 저장할까요?',
                )
            )
                detachIntro(id, content);
            return;
        }
        if (source === 'intro' && changed) {
            window.alert(
                '학원 안내는 별도로 저장됩니다. 먼저 상단에서 배치를 저장하거나 취소해 주세요.',
            );
            return;
        }
        setNotice('');
        setSlide(0);
        setDraft({ area: id, sections: content, source });
        requestAnimationFrame(() =>
            document
                .querySelector('[data-region="' + id + '"]')
                ?.scrollIntoView({ block: 'start' }),
        );
    }
    async function detachIntro(id, content) {
        setSaving(true);
        try {
            const result = await saveSections(content, current.revision);
            setSaved(result);
            clear();
            setDraft({ area: id, sections: result.sections, source: 'intro' });
        } catch (e) {
            setNotice(e.message);
        } finally {
            setSaving(false);
        }
    }
    // 우클릭 위치는 창을 열기 전에 받아 둔다. 고르기 전에는 배치나 선택을 바꾸지 않는다.
    function openTemplates(position) {
        if (nextId) setTemplateTarget({ position });
    }
    function createRegion({ boxes, name, frame, options }) {
        if (!nextId) return;
        const position = templateTarget?.position;
        setTemplateTarget(null);
        const item = {
            id: nextId,
            width: 12,
            height: 0,
            ...options,
            boxes: structuredClone(boxes),
            ...(name && { label: name }),
            ...(frame && { frame }),
        };
        if (free) item.position = newPosition(layout, grid.current);
        const added = free && position ? place(item, { ...position, width: 5000 }) : item;
        start(nextId, { ...sections, layout: [...layout, added] });
    }
    function close(result) {
        actions.close();
        if (result) {
            setSaved(result);
            if (area) select(area);
            clear();
            setPreview(false);
            setNotice(
                (area
                    ? regionName(result.sections.layout?.find((r) => r.id === area) ?? { id: area })
                    : '메인 배치') + ' 변경 사항을 저장했습니다.',
            );
        }
        if (draft?.source === 'banners' && !result) setSlide(0);
        setPreviewSlide(null);
        setDraft(null);
    }

    function renderRegion(item, source, active) {
        if (item.boxes) return <CanvasView boxes={item.boxes} preview={editing} />;
        const fields = item.data ?? sections;
        switch (source) {
            case 'banners': {
                const demo = active && previewSlide !== null;
                return (
                    <Banner
                        key={demo ? 'preview' : 'home'}
                        banners={fields.banners}
                        slide={demo ? previewSlide : undefined}
                        setSlide={demo ? setPreviewSlide : undefined}
                        preview={demo || preview}
                        autoPlay={fields.autoPlay}
                        editing={editing}
                    />
                );
            }
            case 'shortcuts':
                return <Shortcuts links={fields.shortcuts} nested={item.tag === 'nav'} />;
            case 'courses':
                return (
                    <CourseList
                        canManage={user?.canManage}
                        sections={fields}
                        guest={!user}
                        preview={current.coursePreview}
                    />
                );
            case 'boards':
                return <BoardList sections={fields} guest={!user} />;
            case 'intro':
                return (
                    <Page
                        key={introVersion}
                        title="MathSite"
                        slug={fields.page ?? fields.from ?? 'home'}
                        className="home-intro"
                        homeEditor={{
                            open: active,
                            close: () => {
                                bumpIntro((n) => n + 1);
                                close();
                            },
                        }}
                        fallback={<p>관리자가 허용한 수학 강의를 온라인으로 학습할 수 있습니다.</p>}
                    />
                );
        }
    }
    if (!current)
        return error ? (
            <p role="alert">
                메인 설정을 불러오지 못했습니다. <button onClick={reload}>다시 시도</button>
            </p>
        ) : (
            <p role="status">메인 화면을 불러오는 중…</p>
        );
    return (
        <>
            {canEditPage(user) && (
                <PageEditSwitch active={mode} disabled={saving || !!area} onClick={toggle} />
            )}
            {editing && error && (
                <p role="alert">
                    메인 설정을 불러오지 못했습니다. <button onClick={reload}>다시 시도</button>
                </p>
            )}
            {editing && current && !area && (
                <HomeTools
                    sections={sections}
                    revision={current.revision}
                    changed={changed}
                    add={nextId ? openTemplates : null}
                    addFrame={createRegion}
                    layout={layout}
                    loadLayout={update}
                    preview={preview}
                    setPreview={setPreview}
                    revert={revert}
                    saved={close}
                    saving={saving}
                    setSaving={setSaving}
                    free={free}
                    switchLayout={switchLayout}
                    undo={undo}
                    redo={redo}
                    expand={expand}
                    grid={grid}
                    setMargins={setMargins}
                    command={actions.command}
                    copied={actions.copied}
                >
                    {showingTools && (
                        <FreeLayoutTools
                            layout={layout}
                            selected={focused}
                            group={group}
                            command={actions.command}
                            sections={sections}
                            select={select}
                            update={update}
                            edit={start}
                        />
                    )}
                </HomeTools>
            )}
            {notice && (
                <p role="status" className="home-saved">
                    {notice}
                </p>
            )}
            {showingTools && actions.menu}
            {showingTools && templateTarget && (
                <Suspense fallback={<p role="status">영역 템플릿을 불러오는 중…</p>}>
                    <RegionTemplates
                        regions={layout
                            .filter((item) => item.boxes)
                            .map((item) => ({
                                name: regionName(item),
                                options: regionOptions(item),
                                boxes: item.boxes,
                                frame: item.frame,
                            }))}
                        onSelect={createRegion}
                        onClose={() => setTemplateTarget(null)}
                    />
                </Suspense>
            )}
            <div
                onContextMenu={showingTools ? actions.open : undefined}
                ref={grid}
                style={
                    margins
                        ? {
                              '--margin-left': margins.left + 'px',
                              '--margin-right': margins.right + 'px',
                          }
                        : undefined
                }
                className={
                    'home-grid' +
                    (showingTools ? ' arranging' : '') +
                    (free && !area ? ' free-grid' : '') +
                    (!area && layout[0].position?.wide ? ' wide-grid' : '') +
                    (!area && margins ? ' custom-margins' : '')
                }
                onClickCapture={(event) => {
                    if (
                        editing &&
                        event.target.closest('a') &&
                        !event.target.closest('.page-editor,.section-editor,.canvas-studio')
                    )
                        event.preventDefault();
                }}
            >
                {(area ? (sections.layout ?? defaultLayout) : layout).map(
                    (item, index, displayed) => {
                        if (item.hidden) return null;
                        const source = item.source ?? item.id;
                        const { id, boxes, frame } = item;
                        const active = area === id;
                        const opened = active && previewSlide === null;
                        const custom = !!boxes;
                        return (
                            <HomeRegion
                                animate={!editing || preview}
                                key={id}
                                layout={displayed}
                                index={index}
                                edit={showingTools ? () => start(id) : null}
                                opened={opened}
                                selected={showingTools && group.includes(item)}
                                group={group.includes(item) ? group : null}
                                offset={group.includes(item) ? offset : null}
                                showShift={showShift}
                                sections={sections}
                                update={update}
                                select={select}
                            >
                                <div
                                    className={
                                        source === 'intro' ? 'region-body' : 'region-body home'
                                    }
                                    data-frame={frame}
                                >
                                    {!(opened && (custom || source === 'banners')) &&
                                        renderRegion(item, source, active)}
                                    {active && source !== 'intro' && (
                                        <Suspense
                                            fallback={<p role="status">편집 도구를 불러오는 중…</p>}
                                        >
                                            <SectionEditor
                                                area={source}
                                                label={regionName(item)}
                                                item={item}
                                                original={current}
                                                sections={sections}
                                                layoutChanged={changed}
                                                onChange={(next) =>
                                                    setDraft({ area, source, sections: next })
                                                }
                                                slide={
                                                    slide %
                                                    (item.data?.banners ?? sections.banners).length
                                                }
                                                setSlide={setSlide}
                                                previewSlide={previewSlide}
                                                setPreviewSlide={setPreviewSlide}
                                                onClose={close}
                                            />
                                        </Suspense>
                                    )}
                                </div>
                            </HomeRegion>
                        );
                    },
                )}
            </div>
        </>
    );
}
