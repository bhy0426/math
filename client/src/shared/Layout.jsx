import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from './auth';
import { useAction } from './hooks';
import { api } from './api';
import PopupNotice from './PopupNotice';
import { memberLabel } from './memberLabel.mjs';
import ManagerMenu from '../pages/manager/ManagerMenu';
import { managerNavigation, managerTabPath } from '../pages/manager/navigation';
import { currentPage, mainNavigation } from './site-navigation';

// 사이트 전체의 배치와 메뉴만 구성한다. 공용 입력/페이지 컴포넌트에서는 이 파일을 참조하지 않는다.
export default function Layout({ children }) {
    const { user, changeSession, fields, error, emailEnabled } = useAuth();
    const viewer = user ? `${user.id}:${user.canManage}` : 'guest';
    const action = useAction();
    const navigate = useNavigate();
    const location = useLocation();
    const [params] = useSearchParams();
    const page = currentPage(location.pathname);
    const managing = page.to === '/manager' && user?.canManage;
    const manager = managerNavigation(emailEnabled, params.get('tab') || undefined);
    const breadcrumb = managing ? manager.active?.label || page.label : page.breadcrumb;

    return (
        <>
            <header className="site-header">
                <div className="site-header-inner">
                    <div className="utility-row">
                        <nav className="account-nav" aria-label="계정 메뉴">
                            {user ? (
                                <>
                                    <NavLink to="/user">
                                        {memberLabel(user, fields)} · 내 정보
                                    </NavLink>
                                    {user.canManage && <ManagerMenu />}
                                    <button
                                        data-leaves-page
                                        disabled={action.busy}
                                        onClick={() =>
                                            action.run(async () => {
                                                await changeSession(
                                                    () => api('POST', '/auth/logout'),
                                                    {
                                                        logout: true,
                                                    },
                                                );
                                                navigate('/');
                                            })
                                        }
                                    >
                                        로그아웃
                                    </button>
                                </>
                            ) : (
                                <NavLink to="/login">로그인</NavLink>
                            )}
                        </nav>
                    </div>
                    <div className="brand-row">
                        <h1>
                            <Link className="brand-link" to="/">
                                MathSite
                            </Link>
                        </h1>
                        <span className="brand-subtitle">수학 학원</span>
                    </div>
                    <nav className="site-nav" aria-label="주요 메뉴">
                        {mainNavigation.map((item) => (
                            <NavLink key={item.to} to={item.to} end={item.to === '/'}>
                                {item.label}
                            </NavLink>
                        ))}
                    </nav>
                </div>
                {(error || action.message) && <p role="status">{error || action.message}</p>}
            </header>
            <main key={viewer} className={`site-main${page.sidebar ? ' has-sidebar' : ''}`}>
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
                    <nav className="site-breadcrumb" aria-label="현재 위치">
                        <Link to="/">홈</Link>
                        <span aria-hidden="true">›</span>
                        <span aria-current="page">{breadcrumb}</span>
                    </nav>
                    {children}
                </div>
            </main>
            <footer className="site-footer">MathSite 수학 학원</footer>
            {user && <PopupNotice key={'popup:' + viewer} />}
        </>
    );
}
