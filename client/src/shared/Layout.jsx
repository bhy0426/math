import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { EditSlot, canEditPage, AdminEditButton } from './components';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from './auth';
import { useAction, useResource } from './hooks';
import { globalLayout } from '../../../shared/page-layouts.mjs';
import { layoutPath } from './layout-editor/layout-document.mjs';
import { SiteLayout, headerStyle } from './site-design';
import './site-header.css';
import { api } from './api';
import {
    SiteSurface,
    BrandRow,
    FooterRow,
    StudyMenu,
    SharedBlocks,
    studyPosition,
    screenFor,
} from './SharedObjects';
import PopupNotice from './PopupNotice';
import { memberLabel } from './memberLabel.mjs';
import ManagerMenu from '../pages/manager/ManagerMenu';
import { NotificationMenu } from '../pages/NotificationsPage';
import { managerNavigation, managerTabPath } from '../pages/manager/navigation';
import { currentPage, loginHref } from './site-navigation';

import { GlobalBar, useGlobalWorkspace } from './layout-editor/GlobalWorkspace';
import GlobalPosition, { freeStyle } from './layout-editor/GlobalPosition';
import { placementFor } from '../../../shared/site-objects.mjs';
const SurfaceCanvas = lazy(() =>
    import('./layout-editor/SurfaceCanvas').then((m) => ({ default: m.SurfaceCanvas })),
);
const compactScreen = window.matchMedia('(max-width: 680px)');
function watch(fn) {
    compactScreen.addEventListener('change', fn);
    return () => compactScreen.removeEventListener('change', fn);
}

// 사이트 전체의 배치와 메뉴만 구성한다. 공용 입력/페이지 컴포넌트에서는 이 파일을 참조하지 않는다.
export default function Layout({ children }) {
    const { user, changeSession, fields, error } = useAuth();
    const [editSlot, setEditSlot] = useState(null);
    const site = useResource(layoutPath(globalLayout));

    const viewer = user ? `${user.id}:${user.canManage}` : 'guest';
    const action = useAction();
    const navigate = useNavigate();
    const location = useLocation();
    const [params] = useSearchParams();
    const page = currentPage(location.pathname);
    const managing = page.to === '/manager' && user?.canManage;
    const manager = managerNavigation(params.get('tab') || undefined);
    const breadcrumb = managing ? manager.active?.label || page.label : page.breadcrumb;

    const home = page.to === '/';
    const term = home ? params.get('q')?.trim() || '' : '';
    const screen = screenFor(location.pathname, term);
    const workspace = useGlobalWorkspace(site, screen, canEditPage(user) ? viewer : null);
    const live = workspace.active ? workspace : null;
    const header = (live ? live.sections : site.data?.sections)?.header;
    const objects = live ? live.display : site.data?.sections.objects;
    const compact = useSyncExternalStore(watch, () => compactScreen.matches);
    function editSurface(kind) {
        if (!live?.interactive || compact) return null;
        return (props) => (
            <Suspense fallback={null}>
                <SurfaceCanvas
                    {...props}
                    item={objects?.[kind]}
                    studio={{
                        directEdit: () => live.edit(kind),
                        directHistory: live,
                        title: kind === 'brand' ? '헤더' : '푸터',
                    }}
                    change={(patch, gesture) => live.surface(kind, patch, gesture)}
                />
            </Suspense>
        );
    }
    const study = !managing && studyPosition(objects, screen);
    const floating = study?.slot === 'free' && !compact;
    const rail = study?.slot === 'free' ? { slot: study.side, width: study.rail } : study;
    const blocks = (slot) => (
        <SharedBlocks {...{ objects, screen, slot, compact }} workspace={compact ? null : live} />
    );
    const positions = (objects?.blocks ?? [])
        .map((item) => placementFor(item, screen))
        .concat(study)
        .filter((pos) => pos?.slot === 'free');
    const minHeight =
        !compact && positions.length
            ? Math.max(...positions.map((pos) => pos.y + pos.height))
            : undefined;
    const sidebar = study && (
        <aside
            className="site-sidebar is-repeat-menu"
            data-floating={floating || undefined}
            data-mobile={objects?.study?.mobile || undefined}
            style={{
                ...(floating ? freeStyle(study) : { marginTop: study.top }),
                backgroundColor: objects?.study?.background,
            }}
        >
            <div className="shared-content" inert={!compact && live?.interactive}>
                <SiteSurface value={objects?.study}>
                    <StudyMenu />
                </SiteSurface>
            </div>
            <GlobalPosition workspace={live} name="학습 메뉴" id="study" pos={study} />
        </aside>
    );
    const mainEditor = home && !term && canEditPage(user);
    // 좁은 화면에서만 쓰는 메뉴 열림 상태. 넓은 화면에서는 메뉴가 항상 보인다.
    const [menuOpen, setMenuOpen] = useState(false);

    useEffect(() => {
        if (!location.hash) window.scrollTo(0, 0);
    }, [location.pathname, location.hash, home && location.search]);

    // 메뉴에서 다른 화면으로 이동하면 메뉴를 닫는다.
    useEffect(() => {
        setMenuOpen(false);
    }, [location.key]);

    // 메뉴가 열려 있을 때 Esc 키를 누르면 닫는다.
    useEffect(() => {
        if (!menuOpen) return;
        function closeOnEscape(event) {
            if (event.key === 'Escape') setMenuOpen(false);
        }
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [menuOpen]);

    return (
        <div className={home && !term ? 'site-home' : 'site-subpage'}>
            <header
                className="site-header"
                style={headerStyle(header)}
                data-designed={header ? '' : undefined}
            >
                <div className="utility-row">
                    <nav className="account-nav site-wrap" aria-label="계정 메뉴">
                        {canEditPage(user) && !live && (
                            <div className="edit-slot">
                                <div ref={setEditSlot} className="page-switch" />
                                {mainEditor && (
                                    <AdminEditButton
                                        className="global-edit"
                                        disabled={!site.data}
                                        onClick={workspace.start}
                                    >
                                        전역 페이지 편집
                                    </AdminEditButton>
                                )}
                            </div>
                        )}
                        {user ? (
                            <>
                                <span className="member-name">
                                    <strong>{memberLabel(user, fields)}</strong> 님
                                </span>
                                <NavLink to="/user">내 정보</NavLink>
                                <NotificationMenu key={viewer} />
                                {user.canManage && (
                                    <ManagerMenu manager={manager} managing={managing} />
                                )}
                                <button
                                    data-leaves-page
                                    disabled={action.busy}
                                    onClick={() =>
                                        action.run(async () => {
                                            await changeSession(() => api('POST', '/auth/logout'), {
                                                logout: true,
                                            });
                                            navigate('/');
                                        })
                                    }
                                >
                                    로그아웃
                                </button>
                            </>
                        ) : (
                            <>
                                <NavLink to={loginHref(term)}>로그인</NavLink>
                                <NavLink to="/register">회원가입</NavLink>
                            </>
                        )}
                    </nav>
                </div>

                <SiteSurface key={screen} value={objects?.brand} editor={editSurface('brand')}>
                    <BrandRow
                        key={location.key + viewer}
                        header={header}
                        menu={objects?.menu}
                        dropdown={objects?.dropdown}
                        activeTo={page.activeTo}
                        term={term}
                        menuOpen={menuOpen}
                        setMenuOpen={setMenuOpen}
                    />
                </SiteSurface>
                {(error || action.message) && (
                    <p className="site-wrap" role="status">
                        {error || action.message}
                    </p>
                )}
            </header>
            {live && <GlobalBar workspace={compact ? null : live} />}
            <div
                className="global-plane"
                ref={live?.plane}
                style={{ minHeight }}
                data-global-edit={live?.interactive || undefined}
            >
                {floating && sidebar}
                {!compact && blocks('free')}
                <main
                    key={viewer + !!live}
                    data-study={rail?.slot || undefined}
                    style={
                        rail && objects?.study ? { '--study-width': rail.width + 'px' } : undefined
                    }
                    className={`site-wrap site-main${managing || study ? ' has-sidebar' : ''}`}
                >
                    {managing && (
                        <aside className="site-sidebar">
                            <h2 className="sidebar-title">학원 관리</h2>
                            <nav className="sidebar-nav" aria-label="관련 메뉴">
                                {manager.items.map((tab) => (
                                    <Link
                                        key={tab.id}
                                        to={managerTabPath(tab)}
                                        aria-current={
                                            tab.id === manager.active?.id ? 'page' : undefined
                                        }
                                    >
                                        {tab.label}
                                    </Link>
                                ))}
                            </nav>
                        </aside>
                    )}
                    {floating ? <div className="site-sidebar" aria-hidden="true" /> : sidebar}
                    <div className="site-content">
                        {blocks('top')}
                        {!home && (
                            <div className={page.children ? 'intro-bar' : undefined}>
                                <nav className="site-breadcrumb" aria-label="현재 위치">
                                    <Link to="/">홈</Link>
                                    <span aria-hidden="true">/</span>
                                    {page.children && (
                                        <>
                                            {page.label}
                                            <span aria-hidden="true">/</span>
                                        </>
                                    )}
                                    <span aria-current="page">{breadcrumb}</span>
                                </nav>
                                {page.children && (
                                    <nav className="intro-nav" aria-label="소개 메뉴">
                                        {page.children.map(({ to, label }) => (
                                            <Link
                                                key={to}
                                                to={to}
                                                aria-current={
                                                    page.activeTo === to ? 'page' : undefined
                                                }
                                            >
                                                {label}
                                            </Link>
                                        ))}
                                    </nav>
                                )}
                            </div>
                        )}
                        {blocks('before')}
                        <EditSlot.Provider value={editSlot}>
                            <SiteLayout.Provider value={live ? { ...site, global: live } : site}>
                                {children}
                            </SiteLayout.Provider>
                        </EditSlot.Provider>
                        {blocks('after')}
                    </div>
                </main>
                <div className="site-wrap">{blocks('bottom')}</div>
            </div>
            <footer
                className="site-footer"
                style={{ backgroundColor: objects?.footer?.background }}
            >
                <SiteSurface key={screen} value={objects?.footer} editor={editSurface('footer')}>
                    <FooterRow />
                </SiteSurface>
            </footer>
            {user && !live && <PopupNotice key={'popup:' + viewer} />}
        </div>
    );
}
