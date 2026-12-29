import { GalleryActions, useGalleryScope } from './canvas-editor/GalleryActions';
import { blockDefaults } from '../../../shared/site-objects.mjs';
import GlobalPosition, { freeStyle } from './layout-editor/GlobalPosition';
import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { mainIds, subIds, studyDefaults, placementFor } from '../../../shared/site-objects.mjs';
import { studentNavigation, siteName } from './site-navigation';
import { menuOptions, navigationStyle } from './site-design';
import DropdownMenu from './DropdownMenu';
import SiteSearch from './SiteSearch';
import logo from '../assets/site/jeong-math.jpg';
import signature from '../assets/site/ding-math.png';
import graphic from '../assets/site/graph1.svg';
import CanvasView, { Underlay } from './canvas-editor/CanvasView';
import useRegionParts from './canvas-editor/useRegionParts';
import './layout-editor/region-surface.css';
import './shared-objects.css';

export const defaultMenu = { main: mainIds, sub: subIds, trigger: 'hover' };
export const menuById = Object.fromEntries(menuOptions.map((m) => [m.id, m]));
export function screenFor(path, search) {
    const pathOnly = path.replace(/\/+$/, '') || '/';
    if (pathOnly === '/') return search ? 'search' : 'home';
    if (pathOnly === '/info') return 'academy';
    if (pathOnly === '/info/teacher') return 'teacher';
    if (pathOnly.startsWith('/info/qna')) return 'qna';
    if (pathOnly.startsWith('/courses/'))
        return pathOnly.includes('/lectures/') ? 'lecture' : 'course';
    return pathOnly.split('/')[1];
}

// 편집 도구와 공개 화면에서 같은 HTML을 렌더링한다.
export function SiteSurface({ value = {}, editor, children }) {
    const [root, setRoot] = useState(null);
    const [target, setTarget] = useState(null);
    const [inspect, setInspect] = useState(null);
    const gallery = useGalleryScope(null, value.boxes);
    const bases = useRegionParts(
        root,
        'site',
        !!editor,
        value.parts,
        inspect,
        gallery,
        value.boxes,
    );
    if (!editor && !value.parts && !value.boxes?.length) return children;
    return (
        <GalleryActions.Provider value={gallery}>
            {editor && target && editor({ target, bases, setInspect })}
            <div className="region-body site-surface" ref={setRoot}>
                <Underlay boxes={value.boxes} editing={!!editor} />
                <div className="region-native" inert={!!editor}>
                    {children}
                </div>
                {(editor || value.boxes?.length > 0) && (
                    <div className="region-art on-page" ref={setTarget}>
                        {!editor && <CanvasView overlay joined boxes={value.boxes} />}
                    </div>
                )}
            </div>
        </GalleryActions.Provider>
    );
}

export function IntroMenu({ menu = defaultMenu, header, activeTo, close }) {
    return (
        <ul className="intro-items">
            {menu.sub.map((id) => {
                const item = menuById[id];
                return (
                    <li key={id}>
                        <Link
                            className="menu-dropdown-link"
                            data-piece={id}
                            to={item.to}
                            style={navigationStyle(header, item, true)}
                            aria-current={item.to === activeTo ? 'page' : undefined}
                            onClick={close}
                        >
                            {item.label}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
export function BrandRow({
    header,
    menu = defaultMenu,
    dropdown,
    activeTo,
    term,
    menuOpen,
    setMenuOpen,
    preview = false,
}) {
    return (
        <div className="site-wrap brand-row">
            <Link data-piece="logo" className="brand-link" to="/" aria-label={siteName + ' 홈'}>
                <img src={logo} alt={siteName} width="1263" height="342" />
            </Link>
            <button
                type="button"
                className="menu-toggle"
                aria-expanded={!!menuOpen}
                aria-controls={preview ? 'preview-menu' : 'site-menu'}
                onClick={() => setMenuOpen(!menuOpen)}
            >
                <span className="menu-toggle-icon" aria-hidden="true" />
                {menuOpen ? '닫기' : '메뉴'}
            </button>
            <div
                id={preview ? 'preview-menu' : 'site-menu'}
                className={menuOpen ? 'site-menu is-open' : 'site-menu'}
            >
                <nav className="site-nav" aria-label="주요 메뉴">
                    {menu.main.map((id) => {
                        const item = menuById[id];
                        return id === 'info' && menu.sub.length ? (
                            <DropdownMenu
                                key={id}
                                piece="info"
                                hoverOpen={menu.trigger === 'hover'}
                                label={item.label}
                                panelStyle={{ backgroundColor: dropdown?.background }}
                                renderPanel={(close) => (
                                    <SiteSurface value={dropdown}>
                                        <IntroMenu
                                            menu={menu}
                                            header={header}
                                            close={close}
                                            activeTo={activeTo}
                                        />
                                    </SiteSurface>
                                )}
                                triggerStyle={navigationStyle(header, item)}

                                activeTo={activeTo}
                            />
                        ) : (
                            <NavLink
                                key={id}
                                data-piece={id}
                                to={item.to}
                                end={item.to === '/'}
                                style={navigationStyle(header, item)}
                            >
                                {item.label}
                            </NavLink>
                        );
                    })}
                </nav>
            </div>
            <SiteSearch initialTerm={term ?? ''} preview={preview} />
        </div>
    );
}
export function FooterRow() {
    return (
        <nav className="site-wrap" aria-label="하단 메뉴">
            <Link data-piece="signature" to="/" className="footer-brand">
                <img src={signature} alt="띵수학" width="329" height="168" />
            </Link>
            {[...subIds, 'courses', 'boards'].map((id) => (
                <Link key={id} data-piece={id} to={menuById[id].to}>
                    {menuById[id].label}
                </Link>
            ))}
            <small data-piece="copyright">© {siteName}</small>
        </nav>
    );
}
export function StudyMenu() {
    return (
        <>
            <div className="study-title">
                <h2 className="sidebar-title" data-piece="title">
                    학습 메뉴
                </h2>
                <img data-piece="decoration" src={graphic} alt="" />
            </div>
            <nav className="sidebar-nav" aria-label="관련 메뉴">
                {studentNavigation.map((item) => (
                    <NavLink
                        key={item.to}
                        data-piece={item.to.slice(1) || 'home'}
                        to={item.to}
                        end={item.to === '/'}
                    >
                        {item.label}
                    </NavLink>
                ))}
            </nav>
        </>
    );
}

export function studyPosition(objects, screen) {
    return placementFor(objects?.study ?? studyDefaults, screen);
}

export function SharedBlocks({ objects, screen, slot, workspace, compact }) {
    return objects?.blocks?.map((item) => {
        const saved = placementFor(item, screen);
        const pos = compact && saved?.slot === 'free' ? blockDefaults.place : saved;
        if (pos?.slot !== slot) return null;
        return (
            <section
                key={item.id}
                aria-label={item.name}
                className="shared-canvas"
                data-floating={slot === 'free' || undefined}
                style={{
                    ...(slot === 'free'
                        ? freeStyle(pos)
                        : { width: pos.width + '%', marginLeft: pos.x + '%', marginTop: pos.top }),
                    backgroundColor: item.background,
                }}
            >
                <div inert={workspace?.interactive} className="shared-content">
                    <CanvasView boxes={item.boxes} overlay={slot === 'free'} />
                </div>
                <GlobalPosition workspace={workspace} name={item.name} id={item.id} pos={pos} />
            </section>
        );
    });
}
