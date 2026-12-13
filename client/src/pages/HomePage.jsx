import { lazy, Suspense, useRef, useState } from 'react';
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
import { captureLayout, newPosition, regionStyle } from './home/free-position.mjs';
import FreeLayoutTools from './home/FreeLayoutTools';
import { RegionTools } from './home/RegionTools';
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
    const { hash } = useLocation();
    const [saved, setSaved] = useState(null);
    const grid = useRef(null);
    const [selected, select] = useState('banners');
    const [mode, setMode] = useState(false);
    const [saving, setSaving] = useState(false);
    const [preview, setPreview] = useState(false);
    const [pending, setPending] = useState(null);
    const [draft, setDraft] = useState(null);
    const [slide, setSlide] = useState(0);
    const [previewSlide, setPreviewSlide] = useState(null);
    const [notice, setNotice] = useState('');

    const current = saved ?? data;
    const editing = canEditPage(user) && mode;
    const area = editing ? draft?.area : null;
    const base = current?.sections ?? defaultSections;
    const layout = (editing && pending) || base.layout || defaultLayout;
    const sections = area ? draft.sections : editing && pending ? { ...base, layout } : base;
    const changed =
        !!pending && JSON.stringify(pending) !== JSON.stringify(base.layout ?? defaultLayout);
    const showingTools = editing && current && !area && !preview && !saving;
    const nextId = nextRegionId(layout);
    const free = !!layout[0].position;
    const focused = layout.some(({ id }) => id === selected) ? selected : layout[0].id;

    function update(next) {
        setNotice('');
        setPending(next);
    }

    function switchLayout() {
        if (!free) {
            update(captureLayout(grid.current, layout));
        } else if (
            window.confirm(
                '자유 좌표를 지우고 현재 순서로 자동 정렬할까요? 배치 저장 전에는 취소할 수 있습니다.',
            )
        ) {
            update(layout.map(({ position, ...item }) => item));
        }
    }

    function revert() {
        if (changed && !window.confirm('저장하지 않은 배치 변경을 취소할까요?')) return false;
        setPending(null);
        setNotice('');
        return true;
    }
    function toggle() {
        if (mode && !revert()) return;
        setPreview(false);
        setMode(!mode);
    }
    function start(id, content = sections) {
        if (id === 'intro' && changed) {
            window.alert(
                '학원 안내는 별도로 저장됩니다. 먼저 상단에서 배치를 저장하거나 취소해 주세요.',
            );
            return;
        }
        setNotice('');
        setDraft({ area: id, sections: content });
        requestAnimationFrame(() =>
            document
                .querySelector('[data-region="' + id + '"]')
                ?.scrollIntoView({ block: 'start' }),
        );
    }
    function add(boxes) {
        const item = {
            id: nextId,
            width: 12,
            height: 0,
            boxes: boxes ?? [textBox('새 안내 문구', 64, 60, 540, 80, 46)],
        };
        if (free) item.position = newPosition(layout, grid.current);
        select(nextId);
        start(nextId, { ...sections, layout: [...layout, item] });
    }
    function close(result) {
        if (result) {
            setSaved(result);
            setPending(null);
            setPreview(false);
            setNotice((area ? regionName(area) : '메인 배치') + ' 변경 사항을 저장했습니다.');
        }
        if (area === 'banners' && !result) setSlide(0);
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
        intro: (
            <Page
                title="MathSite"
                slug="home"
                className="home-intro"
                homeEditor={{ open: area === 'intro', close: () => close() }}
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
            <div
                ref={grid}
                className={
                    'home-grid' +
                    (showingTools ? ' arranging' : '') +
                    (free && !area ? ' free-grid' : '')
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
                {(sections.layout ?? defaultLayout).map((item, index) => {
                    const { id, boxes, frame } = item;
                    const active = area === id;
                    const opened = active && previewSlide === null;
                    const custom = !!boxes;
                    if (!custom && !parts[id]) {
                        if (hash !== '#' + id) return null;
                        return (
                            <p key={id} id={id} className="home-login-note">
                                {id === 'courses' ? '수강 가능 강좌' : '공지사항'} 목록은 로그인 후
                                볼 수 있습니다. <Link to="/login">로그인</Link>
                            </p>
                        );
                    }
                    return (
                        <div
                            key={id}
                            id={id}
                            data-region={id}
                            className={
                                'home-region' +
                                (showingTools ? ' edit-region' : '') +
                                (opened ? ' opened' : '')
                            }
                            data-selected={showingTools && free && focused === id ? '' : undefined}
                            onPointerDown={showingTools && free ? () => select(id) : undefined}
                            style={regionStyle(item, index)}
                        >
                            {showingTools && (
                                <RegionTools
                                    layout={layout}
                                    index={index}
                                    update={update}
                                    edit={() => start(id)}
                                />
                            )}
                            <div
                                className={id === 'intro' ? 'region-body' : 'region-body home'}
                                data-frame={frame}
                            >
                                {!(opened && (custom || id === 'banners')) &&
                                    (custom ? (
                                        <CanvasView boxes={boxes} preview={editing} />
                                    ) : (
                                        parts[id]
                                    ))}
                                {active && id !== 'intro' && (
                                    <Suspense
                                        fallback={<p role="status">편집 도구를 불러오는 중…</p>}
                                    >
                                        <SectionEditor
                                            area={area}
                                            label={regionName(area)}
                                            item={item}
                                            original={current}
                                            sections={sections}
                                            layoutChanged={changed}
                                            onChange={(next) => setDraft({ area, sections: next })}
                                            slide={slide % sections.banners.length}
                                            setSlide={setSlide}
                                            previewSlide={previewSlide}
                                            setPreviewSlide={setPreviewSlide}
                                            onClose={close}
                                        />
                                    </Suspense>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </>
    );
}
