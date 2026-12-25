import { useEffect, lazy, Suspense, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { defaultLayout, defaultSections } from '../../../shared/home-sections.mjs';
import { regionOptions } from '../../../shared/region-options.mjs';
import { useAuth } from '../shared/auth';
import { siteName } from '../shared/site-navigation';
import { PageEditSwitch, canEditPage } from '../shared/components';
import HomeContent from './home/HomeContent';
import HomeTools from './home/HomeTools';
import useHomeSections from './home/useHomeSections';
import MarginRuler from './home/MarginRuler';
import useRegionMenu from './home/RegionMenu';
import useHomeLayout from './home/useHomeLayout';
import useRegionMotion from './home/useRegionMotion';
import { newPosition, place, visualOrder } from './home/free-position.mjs';
import FreeLayoutTools from './home/FreeLayoutTools';
import { HomeRegion } from './home/RegionTools';
import { localPoint } from './home/zones.mjs';
import { nextRegionId, regionName, separateCopies } from './home/regions.mjs';
import './home.css';
import './home/regions.css';

const RegionTemplates = lazy(() => import('../shared/region-templates/RegionTemplates'));
const SectionEditor = lazy(() => import('./home/SectionEditor'));

export default function HomePage() {
    useEffect(() => {
        document.title = siteName;
    }, []);
    const { user } = useAuth();
    const { current, error, reload, saving, saveSections } = useHomeSections(user);
    const { hash, key } = useLocation();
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
    const [preview, setPreview] = useState(false);
    const [layoutOpen, setLayoutOpen] = useState(false);
    const [templateTarget, setTemplateTarget] = useState(null);
    const [draft, setDraft] = useState(null);
    const [slide, setSlide] = useState(0);
    const [previewSlide, setPreviewSlide] = useState(null);
    const [notice, setNotice] = useState('');

    const editing = canEditPage(user) && mode;
    const area = editing ? draft?.area : null;
    const base = current?.sections ?? defaultSections;
    const layoutState = useHomeLayout(grid, editing && !!current, base);
    const {
        layout,
        page,
        free,
        changed,
        clear,
        undo,
        redo,
        margins,
        headerScroll,
        previewSpacing,
    } = layoutState;
    useRegionMotion(grid, layout, headerScroll, !!current && (!editing || preview));
    const sections = area ? draft.sections : layoutState.sections;
    const showingTools = editing && current && !area && !preview && !saving;
    const nextId = nextRegionId(layout);
    // 화면에 그릴 영역 목록. 그리는 순서는 visualOrder가 정한다(좁은 화면에서 쌓이는 순서).
    // 편집 도구를 쓰는 중(넓은 화면 전용)에는 목록 순서 그대로 그린다.
    // 방향키로 영역을 옮길 때 순서가 바뀌어 요소가 재배치되면 키보드 포커스를 잃기 때문이다.
    const displayed = area ? (sections.layout ?? defaultLayout) : layout;
    const drawOrder = showingTools
        ? displayed.map((item, index) => ({ item, index }))
        : visualOrder(displayed);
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
        page,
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
        layoutState.update(separateCopies(next, base), nextMargins, header);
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
        setLayoutOpen(false);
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
        try {
            const result = await saveSections(content);
            clear();
            setDraft({ area: id, sections: result.sections, source: 'intro' });
        } catch (e) {
            setNotice(e.message);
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
        let added = item;
        if (free && position && page) {
            added = place(item, {
                ...localPoint(page, item.position, position),
                width: 5000,
            });
        }
        start(nextId, { ...sections, layout: [...layout, added] });
    }
    function close(result) {
        actions.close();
        if (result) {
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

    async function save() {
        close(await saveSections(sections));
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
                    layoutState={layoutState}
                    add={nextId ? openTemplates : null}
                    addFrame={createRegion}
                    loadLayout={update}
                    preview={preview}
                    setPreview={setPreview}
                    revert={revert}
                    onSave={save}
                    saving={saving}
                    layoutOpen={layoutOpen}
                    toggleLayout={() => setLayoutOpen((open) => !open)}
                    command={actions.command}
                    copied={actions.copied}
                >
                    {showingTools && (
                        <FreeLayoutTools
                            page={page}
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
                    {!preview && layoutOpen && (
                        <MarginRuler
                            grid={grid}
                            layout={layout}
                            selected={group.length === 1 ? group[0] : null}
                            disabled={saving}
                            margins={margins}
                            apply={update}
                            preview={previewSpacing}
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
                style={{
                    '--margin-left': (margins?.left ?? 0) + 'px',
                    '--margin-right': (margins?.right ?? 0) + 'px',
                    '--head-room': (page?.header ?? 0) + 'px',
                    '--foot-room': (page?.footer ?? 0) + 'px',
                    '--body-min': (margins?.bodyHeight ?? 0) + 'px',
                }}
                className={
                    'home-grid' +
                    (showingTools ? ' arranging' : '') +
                    (free && !area ? ' free-grid' : '') +
                    (!area && layout[0].position?.wide ? ' wide-grid' : '') +
                    (!area && margins?.left != null ? ' custom-margins' : '')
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
                {showingTools && layoutOpen && free && page && (
                    <div
                        className="zone-lines"
                        aria-hidden="true"
                        style={{
                            left: -page.origin,
                            width: page.width,
                            '--side-l': page.left + 'px',
                            '--side-r': page.right + 'px',
                        }}
                    >
                        <i />
                        <i />
                        <i />
                    </div>
                )}
                {drawOrder.map(({ item, index }) => {
                    if (item.hidden) return null;
                    const source = item.source ?? item.id;
                    const { id, boxes, frame } = item;
                    const active = area === id;
                    const opened = active && previewSlide === null;
                    const custom = !!boxes;
                    return (
                        <HomeRegion
                            page={free && !area ? page : null}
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
                                className={source === 'intro' ? 'region-body' : 'region-body home'}
                                data-frame={frame}
                            >
                                {!(opened && (custom || source === 'banners')) && (
                                    <HomeContent
                                        item={item}
                                        sections={sections}
                                        editing={editing}
                                        preview={preview}
                                        coursePreview={current.coursePreview}
                                        active={active}
                                        previewSlide={previewSlide}
                                        setPreviewSlide={setPreviewSlide}
                                        onClose={close}
                                    />
                                )}
                                {active && source !== 'intro' && (
                                    <Suspense
                                        fallback={<p role="status">편집 도구를 불러오는 중…</p>}
                                    >
                                        <SectionEditor
                                            area={source}
                                            label={regionName(item)}
                                            item={item}
                                            original={current.sections}
                                            onSave={save}
                                            saving={saving}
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
                })}
            </div>
        </>
    );
}
