import { useEffect, lazy, Suspense, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { defaultLayout, defaultSections } from '../../../shared/home-sections.mjs';
import { useAuth } from '../shared/auth';
import { PageEditSwitch, Page, canEditPage } from '../shared/components';
import CanvasView from '../shared/canvas-editor/CanvasView';
import { textBox } from '../shared/canvas-editor/presets.mjs';
import { useResource } from '../shared/hooks';
import school from '../assets/site/school.svg';
import play from '../assets/site/play.svg';
import question from '../assets/site/qna.svg';
import news from '../assets/site/news.svg';
import Banner from './home/Banner';
import { CourseList, BoardList } from './home/HomeLists';
import { HomeTools } from './home/HomeTools';
import useRegionMenu from './home/RegionMenu';
import useHomeLayout from './home/useHomeLayout';
import { newPosition, place } from './home/free-position.mjs';
import FreeLayoutTools from './home/FreeLayoutTools';
import { HomeRegion } from './home/RegionTools';
import { nextRegionId, regionName } from './home/regions.mjs';
import './home.css';
import './home/regions.css';

const SectionEditor = lazy(() => import('./home/SectionEditor'));
const icons = { '/info': school, '/courses': play, '/info#qna': question, '/boards': news };

function Shortcuts({ links }) {
    return (
        <nav className="home-shortcuts" aria-label="바로가기">
            {links.map(({ to, label, text }) => (
                <Link key={to} to={to}>
                    <img src={icons[to]} alt="" />
                    <span>
                        <b>{label}</b>
                        <small>{text}</small>
                    </span>
                </Link>
            ))}
        </nav>
    );
}

export default function HomePage() {
    const { user } = useAuth();
    const { data, error, reload } = useResource('/pages/home-sections');
    const { hash, key } = useLocation();
    const [saved, setSaved] = useState(null);
    const grid = useRef(null);
    const [selected, select] = useState(null);
    const [mode, setMode] = useState(false);
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState(false);
    const [introVersion, bumpIntro] = useState(0);
    const [draft, setDraft] = useState(null);
    const [slide, setSlide] = useState(0);
    const [previewSlide, setPreviewSlide] = useState(null);
    const [notice, setNotice] = useState('');

    const current = saved ?? data;
    const editing = canEditPage(user) && mode;
    const area = editing ? draft?.area : null;
    const base = current?.sections ?? defaultSections;
    const {
        layout,
        changed,
        update: push,
        clear,
        switchLayout,
        undo,
        redo,
        expand,
    } = useHomeLayout(grid, editing && !!current, base.layout ?? defaultLayout);
    const sections = area ? draft.sections : changed ? { ...base, layout } : base;
    const showingTools = editing && current && !area && !preview && !saving;
    const nextId = nextRegionId(layout);
    const free = !!layout[0].position;
    const focused =
        layout.find((r) => r.id === selected && !r.hidden)?.id ?? layout.find((r) => !r.hidden)?.id;
    const actions = useRegionMenu({
        grid,
        layout,
        select,
        selected: free ? focused : selected,
        edit: start,
        update,
        add,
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

    function update(next) {
        setNotice('');
        push(next);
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
        if (source === 'intro' && changed) {
            window.alert(
                '학원 안내는 별도로 저장됩니다. 먼저 상단에서 배치를 저장하거나 취소해 주세요.',
            );
            return;
        }
        setNotice('');
        setDraft({ area: id, sections: content, source });
        requestAnimationFrame(() =>
            document
                .querySelector('[data-region="' + id + '"]')
                ?.scrollIntoView({ block: 'start' }),
        );
    }
    function add(boxes, position) {
        const item = {
            id: nextId,
            width: 12,
            height: 0,
            boxes: boxes ?? [textBox('새 안내 문구', 64, 60, 540, 80, 46)],
        };
        if (free) item.position = newPosition(layout, grid.current);
        select(nextId);
        const added = free && position ? place(item, { ...position, width: 5000 }) : item;
        start(nextId, { ...sections, layout: [...layout, added] });
    }
    function close(result) {
        actions.close();
        if (result) {
            setSaved(result);
            clear();
            setPreview(false);
            setNotice(
                (area
                    ? regionName(area, draft.source === area ? null : draft.source)
                    : '메인 배치') + ' 변경 사항을 저장했습니다.',
            );
        }
        if (draft?.source === 'banners' && !result) setSlide(0);
        setPreviewSlide(null);
        setDraft(null);
    }

    const parts = {
        banners: (
            <Banner
                key={previewSlide !== null ? 'preview' : 'home'}
                banners={sections.banners}
                slide={previewSlide ?? slide}
                setSlide={previewSlide !== null ? setPreviewSlide : setSlide}
                preview={previewSlide !== null || preview}
                autoPlay={sections.autoPlay}
                editing={editing}
            />
        ),
        shortcuts: <Shortcuts links={sections.shortcuts} />,
        courses: user && <CourseList canManage={user.canManage} sections={sections} />,
        boards: user && <BoardList sections={sections} />,
        intro: (active) => (
            <Page
                key={introVersion}
                title="MathSite"
                slug="home"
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
        ),
    };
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
                    add={nextId ? add : null}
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
                    command={actions.command}
                    copied={actions.copied}
                >
                    {free && showingTools && (
                        <FreeLayoutTools
                            layout={layout}
                            selected={focused}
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
            <div
                onContextMenu={showingTools ? actions.open : undefined}
                ref={grid}
                className={
                    'home-grid' +
                    (showingTools ? ' arranging' : '') +
                    (free && !area ? ' free-grid' : '') +
                    (!area && layout[0].position?.wide ? ' wide-grid' : '')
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
                        if (!custom && !parts[source]) {
                            if (
                                hash !== '#' + id &&
                                !(
                                    hash === '#' + source &&
                                    displayed.find((r) => r.id === source)?.hidden &&
                                    displayed.find((r) => r.source === source) === item
                                )
                            )
                                return null;
                            return (
                                <p key={id} id={id} className="home-login-note">
                                    {source === 'courses' ? '수강 가능 강좌' : '공지사항'} 목록은
                                    로그인 후 볼 수 있습니다. <Link to="/login">로그인</Link>
                                </p>
                            );
                        }
                        return (
                            <HomeRegion
                                key={id}
                                layout={displayed}
                                index={index}
                                edit={showingTools ? () => start(id) : null}
                                opened={opened}
                                selected={showingTools && free && focused === id}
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
                                        (custom ? (
                                            <CanvasView boxes={boxes} preview={editing} />
                                        ) : source === 'intro' ? (
                                            parts.intro(active)
                                        ) : (
                                            parts[source]
                                        ))}
                                    {active && source !== 'intro' && (
                                        <Suspense
                                            fallback={<p role="status">편집 도구를 불러오는 중…</p>}
                                        >
                                            <SectionEditor
                                                area={source}
                                                label={regionName(
                                                    area,
                                                    draft.source === area ? null : draft.source,
                                                )}
                                                item={item}
                                                original={current}
                                                sections={sections}
                                                layoutChanged={changed}
                                                onChange={(next) =>
                                                    setDraft({ area, source, sections: next })
                                                }
                                                slide={slide % sections.banners.length}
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
