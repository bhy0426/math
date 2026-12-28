import { createContext, useContext, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { pageLayouts } from '../../../../shared/page-layouts.mjs';
import { PageIntro } from '../components';
import { siteName } from '../site-navigation';
import RegionSurface from './RegionSurface';
import LayoutEditor from './LayoutEditor';
import { useLayoutConfig } from './useLayoutState';
import './page-layout.css';

const Content = createContext(null);

// 배치 문서에는 영역 설정과 꾸미기용 상자만 둔다. 폼·목록·동작과 권한은 각 화면이 담당한다.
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
        separateCopies: (layout) => layout,
        copyRegion: (item, id) => structuredClone({ ...item, id }),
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
    const { item, editing } = props;
    const { intro, parts } = useContext(Content);
    const { regionName } = useLayoutConfig();
    const content = parts[item.id];
    const original = ['intro', 'qna'].includes(item.id)
        ? '기존 본문 편집'
        : item.id === 'profile'
          ? '강사 정보 편집'
          : null;
    return (
        <RegionSurface {...props} originalLabel={original}>
            {({ active, replace, onClose }) =>
                item.id === 'intro' ? (
                    <PageIntro
                        {...intro}
                        primaryPage
                        homeEditor={{ open: active, replace, close: () => onClose() }}
                    />
                ) : (
                    <div className="page-layout">
                        <div className="page-content">
                            {typeof content === 'function'
                                ? content({ ...props, active, replace, onClose })
                                : content}
                            {editing && !content && (
                                <p className="layout-placeholder">
                                    {regionName(item)} · 표시할 내용이 있을 때 보입니다.
                                </p>
                            )}
                        </div>
                    </div>
                )
            }
        </RegionSurface>
    );
}
