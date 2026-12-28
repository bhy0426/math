import { createContext, lazy, Suspense, useContext, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { pageLayouts } from '../../../../shared/page-layouts.mjs';
import { PageIntro } from '../components';
import { siteName } from '../site-navigation';
import CanvasView from '../canvas-editor/CanvasView';
import LayoutEditor from './LayoutEditor';
import { useLayoutConfig } from './useLayoutState';
import './page-layout.css';

const Content = createContext(null);
const RegionEditor = lazy(() => import('./RegionEditor'));

// 배치 문서에는 영역의 이름과 좌표만 둔다. 폼·목록·동작과 권한은 각 화면이 담당한다.
function configFor(slug, pathname) {
    const config = pageLayouts[slug];
    const { names, required } = config;
    const isFree = (item) => Boolean(item.boxes);
    function regionName(item) {
        return item.label || names[item.id] || '자유 영역 ' + item.id.slice('custom-'.length);
    }
    return {
        ...config,
        useFallback: true,
        pathname,
        name: config.title.replace(/ 배치$/, ''),
        regionName,
        audienceNote: '이 화면을 볼 수 있는 사용자 중에서 표시 대상을 정합니다.',
        audienceHints: {},
        units: [['영역 배치와 설정', 'layout', 'margins', 'headerScroll']],
        summary: (_, doc) =>
            doc.layout
                .filter((r) => !r.hidden)
                .map(regionName)
                .join(' · '),
        canCopy: isFree,
        canDelete: (item) => !required.includes(item.id),
        canRestrict: isFree,
        canEdit: (item) => isFree(item) || ['intro', 'qna', 'profile'].includes(item.id),
        editLabel: (item) => (item.id === 'profile' ? '강사 소개 편집' : '영역 편집'),
        separateCopies: (layout) => layout,
        copyRegion: (item, id) => structuredClone({ ...item, id }),
        prepareEdit(id, layout, changed) {
            if (changed && Object.hasOwn(names, id)) {
                window.alert(
                    '안내와 프로필은 별도로 저장됩니다. 먼저 배치를 저장하거나 취소해 주세요.',
                );
                return 'cancel';
            }
            return 'edit';
        },
    };
}

export default function PageLayout({
    slug,
    regions,
    children,
    className = '',
    actions,
    outside,
    ...intro
}) {
    const { pathname } = useLocation();
    const config = useMemo(
        () =>
            configFor(slug, ['login', 'register', 'reset'].includes(slug) ? '/' + slug : pathname),
        [slug, pathname],
    );
    useEffect(() => {
        document.title = (intro.documentTitle || intro.title) + ' | ' + siteName;
    }, [intro.documentTitle, intro.title]);
    return (
        <Content.Provider
            value={{ intro: { ...intro, slug }, parts: { body: children, ...regions } }}
        >
            <article className={'layout-page ' + className} data-layout={slug}>
                {outside}
                <LayoutEditor
                    config={config}
                    region={PageRegion}
                    actions={actions}
                    message={intro.message}
                />
            </article>
        </Content.Provider>
    );
}

function PageRegion(props) {
    const { item, editing, active, opened, onClose, current, regionPreview, setRegionPreview } =
        props;
    const { intro, parts } = useContext(Content);
    const { regionName } = useLayoutConfig();
    const content = parts[item.id];
    if (item.boxes)
        return (
            <div className="region-body" data-frame={item.frame}>
                {!opened && <CanvasView boxes={item.boxes} preview={editing} />}
                {active && (
                    <Suspense fallback={<p role="status">편집 도구를 불러오는 중…</p>}>
                        <RegionEditor
                            {...props}
                            original={current.sections}
                            label={regionName(item)}
                            previewSlide={regionPreview}
                            setPreviewSlide={setRegionPreview}
                        />
                    </Suspense>
                )}
            </div>
        );
    return (
        <div className="region-body" data-frame={item.frame} inert={editing && !active}>
            {item.id === 'intro' ? (
                <PageIntro
                    {...intro}
                    primaryPage
                    homeEditor={{ open: active, close: () => onClose() }}
                />
            ) : (
                <div className="page-layout">
                    <div className="page-content">
                        {typeof content === 'function' ? content(props) : content}
                        {editing && !content && (
                            <p className="layout-placeholder">
                                {regionName(item)} · 표시할 내용이 있을 때 보입니다.
                            </p>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
