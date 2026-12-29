import { useContext, useEffect, useLayoutEffect, lazy, Suspense, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
function PageTools({ host, children }) {
    return host ? createPortal(children, host) : children;
}
import { useLocation } from 'react-router-dom';
import { regionOptions } from '../../../../shared/region-options.mjs';
import { useAuth } from '../auth';
import { SiteLayout } from '../site-design';
import SiteMargins from './SiteMargins';
import { CanvasPagePath } from '../canvas-editor/CanvasView';
import { PageEditSwitch, canEditPage } from '../components';
import LayoutTools from './LayoutTools';
import PagePopups from './PagePopups';
import SaveReview from './SaveReview';
import useLayoutDocument from './useLayoutDocument';
import MarginRuler from './MarginRuler';
import useRegionMenu from './RegionMenu';
import useLayoutState, { LayoutConfig, useLayoutConfig } from './useLayoutState';
import useRegionMotion from './useRegionMotion';
import { newPosition, place, visualOrder } from './free-position.mjs';
import FreeLayoutTools from './FreeLayoutTools';
import { LayoutRegion } from './RegionTools';
import { localPoint } from './zones.mjs';
import { initialLayout, nextRegionId } from './regions.mjs';
import './regions.css';

const PopupEditor = lazy(() => import('./PopupEditor'));
const RegionTemplates = lazy(() => import('../region-templates/RegionTemplates'));

// 페이지가 바뀌면 편집 이력, 클립보드와 충돌 상태도 함께 비운다.
export default function LayoutEditor({ config, region: RegionBody, actions, message }) {
    const { user } = useAuth();
    // 배치 보관함이 누락된 페이지가 메인의 배치를 읽거나 덮어쓰지 않게 한다.
    if (!config.library?.slug || !config.library.schema)
        throw new Error('페이지 배치 보관함과 검증 규칙을 지정하세요.');
    return (
        <LayoutConfig.Provider value={config}>
            <CanvasPagePath.Provider value={config.pathname}>
                <Workspace
                    key={config.slug + ':' + (user?.id ?? 'guest')}
                    user={user}
                    RegionBody={RegionBody}
                    actions={actions}
                    message={message}
                />
            </CanvasPagePath.Provider>
        </LayoutConfig.Provider>
    );
}

function Workspace({ user, RegionBody, actions, message }) {
    const {
        name,
        initial,
        defaultLayout,
        separateCopies,
        regionName,
        prepareEdit,
        library,
        useFallback,
    } = useLayoutConfig();
    const { current, error, reload, saving, saveSections, review } = useLayoutDocument(user);
    const { hash, key, pathname } = useLocation();
    const grid = useRef(null);
    const [selection, setSelection] = useState([]);
    const [offset, showShift] = useState(null);
    function select(id, toggle = false) {
        if (!toggle) return setSelection(Array.isArray(id) ? id : id ? [id] : []);
        setSelection((prev) =>
            prev.includes(id) ? prev.filter((key) => key !== id) : [...prev, id],
        );
    }
    const [localMode, setMode] = useState(false);
    const [preview, setPreview] = useState(false);
    const [popupOpen, setPopupOpen] = useState(false);
    const [layoutOpen, setLayoutOpen] = useState(false);
    const [templateTarget, setTemplateTarget] = useState(null);
    const [draft, setDraft] = useState(null);
    const [regionPreview, setRegionPreview] = useState(null);
    const [notice, setNotice] = useState('');

    const site = useContext(SiteLayout);
    const mode = !!site.global || localMode;
    const [sitePanel, setSitePanel] = useState('');
    const editingSite = !!sitePanel;
    const placingButtons = Boolean(actions?.active);
    // 버튼 배치 중에는 슬롯으로 이어지는 요소만 활성화하고 기존 폼 값과 포커스 순서를 보존한다.
    useLayoutEffect(() => {
        if (!placingButtons || !grid.current) return;
        const locked = [];
        function freeze(parent) {
            for (const child of parent.children) {
                if (child.inert || child.hasAttribute('data-action-slot')) continue;
                if (child.querySelector('[data-action-slot]')) freeze(child);
                else {
                    child.inert = true;
                    locked.push(child);
                }
            }
        }
        freeze(grid.current);
        return () =>
            locked.forEach((node) => {
                node.inert = false;
            });
    }, [placingButtons, current]);
    const editing = canEditPage(user) && mode && !placingButtons;
    const area = editing ? draft?.area : null;
    const base = current?.sections ?? initial;
    const layoutState = useLayoutState(
        grid,
        editing && !!current,
        base,
        site.data?.sections.margins,
    );
    const {
        layout,
        page,
        free,
        changed,
        clear,
        undo,
        redo,
        margins,
        displayMargins,
        headerScroll,
        previewSpacing,
    } = layoutState;
    const report = site.global?.report;
    const locked = !!(
        area ||
        saving ||
        editingSite ||
        placingButtons ||
        popupOpen ||
        templateTarget ||
        preview
    );
    useLayoutEffect(() => {
        report?.({ dirty: !!changed, blocked: locked });
        return () => report?.(null);
    }, [report, changed, locked]);
    useRegionMotion(grid, layout, headerScroll, !!current && (!editing || preview));
    const sections = area ? draft.sections : layoutState.sections;
    const showingTools = editing && current && !area && !preview && !saving && !editingSite;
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
    const menu = useRegionMenu({
        pasteBlock: site.global?.pasteBlock,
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
    // 숨긴 영역으로 연결한 링크는 첫 사본으로 이동한다.
    useEffect(() => {
        if (editing || !hash || !current) return;
        const id = hash.slice(1);
        const target =
            layout.find((r) => !r.hidden && r.id === id) ?? layout.find((r) => r.source === id);
        if (target)
            grid.current?.querySelector('[data-region="' + target.id + '"]')?.scrollIntoView();
    }, [hash, key, current, editing, layout]);

    function update(next, nextMargins, header) {
        setNotice('');
        layoutState.update(separateCopies(next, base), nextMargins, header);
    }

    function restore(id) {
        layoutState.restore(id);
        select(id);
        setNotice('');
        requestAnimationFrame(() =>
            grid.current
                ?.querySelector('[data-region="' + id + '"]')
                ?.scrollIntoView({ block: 'center' }),
        );
    }

    function resetLayout(clearDecoration) {
        const currentLayout = sections.layout ?? defaultLayout;
        const next = initialLayout(defaultLayout, currentLayout, clearDecoration);
        if (!margins && !headerScroll && JSON.stringify(next) === JSON.stringify(currentLayout)) {
            setNotice('이미 기본 배치입니다.');
            return;
        }
        select(null);
        setLayoutOpen(false);
        // 현재 페이지의 여백과 스크롤만 해제한다. 저장 전까지 한 번에 되돌릴 수 있다.
        update(next, null, null);
    }

    function revert() {
        if (changed && !window.confirm('저장하지 않은 배치 변경을 취소할까요?')) return false;
        clear();
        setNotice('');
        return true;
    }
    function toggle() {
        if (placingButtons && !actions.toggle()) return;
        if (mode && !revert()) return;
        menu.reset();
        select(null);
        setLayoutOpen(false);
        setPreview(false);
        setMode(!mode);
    }
    async function start(id, content = sections) {
        const source = layout.find((item) => item.id === id)?.source ?? id;
        const action = prepareEdit?.(source, layout, changed);
        if (action === 'cancel') return;
        if (action === 'save') {
            try {
                const result = await saveSections(content);
                if (!result) return;
                clear();
                content = result.sections;
            } catch (error) {
                setNotice(error.message);
                return;
            }
        }
        setNotice('');
        const node = grid.current?.querySelector('[data-region="' + id + '"] > .region-body');
        const extent = node && { width: node.offsetWidth, height: node.offsetHeight };
        setDraft({ area: id, sections: content, extent });
        requestAnimationFrame(() =>
            grid.current
                ?.querySelector('[data-region="' + id + '"]')
                ?.scrollIntoView({ block: 'start' }),
        );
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
        menu.close();
        if (result) {
            if (area) select(area);
            clear();
            setPreview(false);
            setNotice(
                result.loaded
                    ? '최신 저장본을 불러왔습니다.'
                    : (area
                          ? regionName(
                                result.sections.layout?.find((r) => r.id === area) ?? { id: area },
                            )
                          : name + ' 배치') + ' 변경 사항을 저장했습니다.',
            );
        }
        setRegionPreview(null);
        setDraft(null);
    }

    async function save() {
        const result = await saveSections(sections);
        if (result) close(result);
    }

    if (!current && (!error || !useFallback))
        return error ? (
            <p role="alert">
                {name} 설정을 불러오지 못했습니다. <button onClick={reload}>다시 시도</button>
            </p>
        ) : (
            <p role="status">{name} 화면을 불러오는 중…</p>
        );
    return (
        <>
            {(!mode || preview) && !placingButtons && sections.popups?.length > 0 && (
                <PagePopups
                    key={pathname + ':' + preview}
                    items={sections.popups}
                    preview={preview}
                />
            )}
            {popupOpen && (
                <Suspense fallback={<p role="status">팝업창을 불러오는 중…</p>}>
                    <PopupEditor
                        items={sections.popups ?? []}
                        close={() => setPopupOpen(false)}
                        apply={(items) => {
                            layoutState.setPopups(items);
                            setPopupOpen(false);
                            setNotice('팝업창을 적용했습니다. 배치 저장을 누르면 공개됩니다.');
                        }}
                    />
                </Suspense>
            )}
            {editing && review && <SaveReview review={review} />}
            {!site.global && canEditPage(user) && (
                <PageEditSwitch
                    active={mode}
                    disabled={
                        saving || !!area || !!actions?.disabledReason || editingSite || !current
                    }
                    disabledReason={actions?.disabledReason}
                    onClick={toggle}
                />
            )}
            {placingButtons && actions.panel}
            {editingSite && site.data && (
                <SiteMargins
                    document={site.data}
                    refresh={site.reload}
                    onClose={(message = '') => {
                        setSitePanel('');
                        setNotice(message);
                    }}
                />
            )}
            {error && (
                <p role="alert">
                    {name} 설정을 불러오지 못했습니다. <button onClick={reload}>다시 시도</button>
                </p>
            )}
            {editing && current && !area && (
                <PageTools host={site.global?.tools}>
                    <LayoutTools
                        layoutState={layoutState}
                        popupOpen={popupOpen}
                        openPopups={() => {
                            menu.close();
                            select(null);
                            setLayoutOpen(false);
                            setPopupOpen(true);
                        }}
                        add={nextId ? openTemplates : null}
                        addFrame={createRegion}
                        loadLayout={update}
                        onReset={resetLayout}
                        onRestore={restore}
                        preview={preview}
                        setPreview={setPreview}
                        revert={revert}
                        onSave={save}
                        saving={saving}
                        layoutOpen={layoutOpen}
                        toggleLayout={() => setLayoutOpen((open) => !open)}
                        command={menu.command}
                        copied={menu.copied}
                        extra={
                            !preview && (
                                <>
                                    {actions?.toggle && (
                                        <button
                                            type="button"
                                            disabled={saving || changed || editingSite}
                                            title={
                                                changed
                                                    ? '현재 배치를 먼저 저장하거나 취소하세요.'
                                                    : undefined
                                            }
                                            onClick={actions.toggle}
                                        >
                                            관리 버튼 배치
                                        </button>
                                    )}
                                    {layoutOpen && !site.global && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={saving || changed || !site.data}
                                                onClick={() => setSitePanel('margins')}
                                            >
                                                사이트 공통 여백
                                            </button>
                                        </>
                                    )}
                                </>
                            )
                        }
                    >
                        {showingTools && (
                            <FreeLayoutTools
                                page={page}
                                layout={layout}
                                selected={focused}
                                group={group}
                                command={menu.command}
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
                    </LayoutTools>
                </PageTools>
            )}
            {notice && (
                <p role="status" className="home-saved">
                    {notice}
                </p>
            )}
            {showingTools && menu.menu}
            {showingTools && templateTarget && (
                <Suspense fallback={<p role="status">영역 템플릿을 불러오는 중…</p>}>
                    <RegionTemplates
                        archive={library}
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
            {message && displayed.some((item) => item.id === 'intro' && item.hidden) && (
                <p role="status">{message}</p>
            )}
            {actions?.top}
            {actions &&
                displayed.some(
                    (item) =>
                        item.hidden &&
                        ((item.id === 'intro' && actions.heading) || item.id === 'qna'),
                ) &&
                actions.toolbar}
            <div
                onContextMenu={showingTools ? menu.open : undefined}
                ref={grid}
                style={{
                    '--margin-left': (displayMargins?.left ?? 0) + 'px',
                    '--margin-right': (displayMargins?.right ?? 0) + 'px',
                    '--head-room': (page?.header ?? 0) + 'px',
                    '--foot-room': (page?.footer ?? 0) + 'px',
                    '--body-min': (margins?.bodyHeight ?? 0) + 'px',
                }}
                className={
                    'home-grid' +
                    (showingTools ? ' arranging' : '') +
                    (free && !area ? ' free-grid' : '') +
                    (!area && layout[0].position?.wide ? ' wide-grid' : '') +
                    (!area && displayMargins?.left != null ? ' custom-margins' : '')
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
                    const { id } = item;
                    const active = area === id;
                    const opened = active && regionPreview === null;
                    return (
                        <LayoutRegion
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
                            <RegionBody
                                item={item}
                                current={current ?? { sections: base }}
                                sections={sections}
                                editing={editing}
                                placingButtons={placingButtons}
                                preview={preview}
                                active={active}
                                opened={opened}
                                regionPreview={regionPreview}
                                setRegionPreview={setRegionPreview}
                                onSave={save}
                                saving={saving}
                                layoutChanged={changed}
                                extent={active ? draft.extent : null}
                                onChange={(next) => setDraft({ ...draft, sections: next })}
                                onClose={close}
                            />
                        </LayoutRegion>
                    );
                })}
            </div>
            {actions?.bottom}
        </>
    );
}
