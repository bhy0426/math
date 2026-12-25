import { useEffect, useState } from 'react';
import { EditSlot, canEditPage } from './components';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from './auth';
import { useAction } from './hooks';
import { api } from './api';
import DropdownMenu from './DropdownMenu';
import logo from '../assets/site/jeong-math.jpg';
import signature from '../assets/site/ding-math.png';
import SiteSearch from './SiteSearch';
import PopupNotice from './PopupNotice';
import { memberLabel } from './memberLabel.mjs';
import ManagerMenu from '../pages/manager/ManagerMenu';
import { NotificationMenu } from '../pages/NotificationsPage';
import { managerNavigation, managerTabPath } from '../pages/manager/navigation';
import {
    currentPage,
    loginHref,
    mainNavigation,
    studentNavigation,
    introLinks,
    siteName,
} from './site-navigation';

// 사이트 전체의 배치와 메뉴만 구성한다. 공용 입력/페이지 컴포넌트에서는 이 파일을 참조하지 않는다.
export default function Layout({ children }) {
    const { user, changeSession, fields, error } = useAuth();
    const [editSlot, setEditSlot] = useState(null);
    const viewer = user ? `${user.id}:${user.canManage}` : 'guest';
    const action = useAction();
    const navigate = useNavigate();
    const location = useLocation();
    const [params] = useSearchParams();
    const page = currentPage(location.pathname, location.hash);
    const managing = page.to === '/manager' && user?.canManage;
    const manager = managerNavigation(params.get('tab') || undefined);
    const breadcrumb = managing ? manager.active?.label || page.label : page.breadcrumb;

    const home = page.to === '/';
    const term = home ? params.get('q')?.trim() || '' : '';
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
            <header className="site-header">
                <div className="utility-row">
                    <nav className="account-nav site-wrap" aria-label="계정 메뉴">
                        {canEditPage(user) && <div className="edit-slot" ref={setEditSlot} />}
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

                <div className="site-wrap brand-row">
                    <Link className="brand-link" to="/" aria-label={siteName + ' 홈'}>
                        <img src={logo} alt={siteName} width="1263" height="342" />
                    </Link>
                    {/* 좁은 화면에서만 보이는 메뉴 열기 버튼 (CSS에서 표시 여부를 정한다) */}
                    <button
                        type="button"
                        className="menu-toggle"
                        aria-expanded={menuOpen}
                        aria-controls="site-menu"
                        onClick={() => setMenuOpen(!menuOpen)}
                    >
                        <span className="menu-toggle-icon" aria-hidden="true" />
                        {menuOpen ? '닫기' : '메뉴'}
                    </button>
                    <div id="site-menu" className={menuOpen ? 'site-menu is-open' : 'site-menu'}>
                        <nav className="site-nav" aria-label="주요 메뉴">
                            {mainNavigation.map((item) =>
                                item.children ? (
                                    <DropdownMenu
                                        key={item.to}
                                        label={item.label}
                                        items={item.children}
                                        activeTo={page.activeTo}
                                    />
                                ) : (
                                    <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                                        {item.label}
                                    </NavLink>
                                ),
                            )}
                        </nav>
                    </div>
                    <SiteSearch key={location.key + viewer} initialTerm={term} />
                </div>
                {(error || action.message) && (
                    <p className="site-wrap" role="status">
                        {error || action.message}
                    </p>
                )}
            </header>
            <main
                key={viewer}
                className={`site-wrap site-main${page.sidebar ? ' has-sidebar' : ''}`}
            >
                {page.sidebar && (
                    <aside className={managing ? 'site-sidebar' : 'site-sidebar is-repeat-menu'}>
                        <h2 className="sidebar-title">{managing ? '학원 관리' : '학습 메뉴'}</h2>
                        <nav className="sidebar-nav" aria-label="관련 메뉴">
                            {managing
                                ? manager.items.map((tab) => (
                                      <Link
                                          key={tab.id}
                                          to={managerTabPath(tab)}
                                          aria-current={
                                              tab.id === manager.active?.id ? 'page' : undefined
                                          }
                                      >
                                          {tab.label}
                                      </Link>
                                  ))
                                : studentNavigation.map((item) => (
                                      <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                                          {item.label}
                                      </NavLink>
                                  ))}
                        </nav>
                    </aside>
                )}
                <div className="site-content">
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
                                            aria-current={page.activeTo === to ? 'page' : undefined}
                                        >
                                            {label}
                                        </Link>
                                    ))}
                                </nav>
                            )}
                        </div>
                    )}
                    <EditSlot.Provider value={editSlot}>{children}</EditSlot.Provider>
                </div>
            </main>
            <footer className="site-footer">
                <nav className="site-wrap" aria-label="하단 메뉴">
                    <Link to="/" className="footer-brand">
                        <img src={signature} alt="띵수학" width="329" height="168" />
                    </Link>
                    {introLinks.map(({ to, label }) => (
                        <Link key={to} to={to}>
                            {label}
                        </Link>
                    ))}
                    <Link to="/courses">강좌</Link>
                    <Link to="/boards">공지사항</Link>
                    <small>© {siteName}</small>
                </nav>
            </footer>
            {user && <PopupNotice key={'popup:' + viewer} />}
        </div>
    );
}
