import { useEffect, useState } from 'react';
import { EditSlot, canEditPage } from './components';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from './auth';
import { useAction } from './hooks';
import { api } from './api';
import DropdownMenu from './DropdownMenu';
import mark from '../assets/site/symbol.svg';
import searchIcon from '../assets/site/search.svg';
import PopupNotice from './PopupNotice';
import { memberLabel } from './memberLabel.mjs';
import ManagerMenu from '../pages/manager/ManagerMenu';
import { NotificationMenu } from '../pages/NotificationsPage';
import { managerNavigation, managerTabPath } from '../pages/manager/navigation';
import { currentPage, mainNavigation } from './site-navigation';

// 사이트 전체의 배치와 메뉴만 구성한다. 공용 입력/페이지 컴포넌트에서는 이 파일을 참조하지 않는다.
export default function Layout({ children }) {
    const { user, changeSession, fields, error } = useAuth();
    const [editSlot, setEditSlot] = useState(null);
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

    useEffect(() => {
        if (!location.hash) window.scrollTo(0, 0);
    }, [location.pathname, location.hash]);

    function searchCourses(event) {
        event.preventDefault();
        const q = event.currentTarget.elements.q.value.trim();
        navigate(q ? '/courses?q=' + encodeURIComponent(q) : '/courses');
    }

    return (
        <>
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
                                <NavLink to="/login">로그인</NavLink>
                                <NavLink to="/register">회원가입</NavLink>
                            </>
                        )}
                    </nav>
                </div>

                <div className="site-wrap brand-row">
                    <Link className="brand-link" to="/">
                        <img src={mark} alt="" />
                        MathSite
                    </Link>
                    <nav className="site-nav" aria-label="주요 메뉴">
                        {mainNavigation.map((item) =>
                            item.children ? (
                                <DropdownMenu
                                    key={item.to}
                                    label={item.label}
                                    items={item.children}
                                    activeTo={page.to === item.to ? item.to + location.hash : null}
                                />
                            ) : (
                                <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                                    {item.label}
                                </NavLink>
                            ),
                        )}
                    </nav>
                    <form className="site-search" role="search" onSubmit={searchCourses}>
                        <input
                            key={location.key}
                            name="q"
                            type="search"
                            aria-label="강좌 검색"
                            placeholder="강좌 검색"
                            maxLength={160}
                            defaultValue={page.to === '/courses' ? params.get('q') || '' : ''}
                        />
                        <button aria-label="강좌 검색 실행">
                            <img src={searchIcon} alt="" />
                        </button>
                    </form>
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
                    <aside className="site-sidebar">
                        <h2 className="sidebar-title">{page.label}</h2>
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
                                : mainNavigation.map((item) => (
                                      <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                                          {item.label}
                                      </NavLink>
                                  ))}
                        </nav>
                    </aside>
                )}
                <div className="site-content">
                    {!home && (
                        <nav className="site-breadcrumb" aria-label="현재 위치">
                            <Link to="/">홈</Link>
                            <span aria-hidden="true">›</span>
                            <span aria-current="page">{breadcrumb}</span>
                        </nav>
                    )}
                    <EditSlot.Provider value={editSlot}>{children}</EditSlot.Provider>
                </div>
            </main>
            <footer className="site-footer">
                <nav className="site-wrap" aria-label="하단 메뉴">
                    <Link to="/" className="footer-brand">
                        MathSite
                    </Link>
                    <Link to="/info">학원 소개</Link>
                    <Link to="/info#qna">Q&amp;A</Link>
                    <Link to="/courses">강좌</Link>
                    <Link to="/boards">공지사항</Link>
                    <small>© MathSite</small>
                </nav>
            </footer>
            {user && <PopupNotice key={'popup:' + viewer} />}
        </>
    );
}
