import { adminLoginPage } from '../../../shared/login-paths.mjs';
import { teacherLink } from '../../../shared/banner-links.mjs';

export const siteName = '띵수학 정다움 연구실';

export function searchHref(q, type = 'all', page = 1) {
    if (!q) return '/';
    const params = new URLSearchParams({ q });
    if (type !== 'all') params.set('type', type);
    if (page > 1) params.set('page', page);
    return '/?' + params;
}

export function loginHref(q) {
    return q ? '/login?' + new URLSearchParams({ search: q }) : '/login';
}
export const introLinks = [
    { to: '/info', label: '학원 소개' },
    teacherLink,
    { to: '/info/qna', label: 'Q&A' },
];

// 상단 메뉴와 소개 화면에서 같은 순서와 주소를 쓴다.
const pages = [
    { to: '/', label: '메인', main: true },
    {
        to: '/info',
        label: '소개',
        children: introLinks,
        main: true,
    },
    { to: '/courses', label: '강좌', main: true, sidebar: true },
    { to: '/boards', label: '공지사항', main: true, sidebar: true },
    { to: '/user', label: '내 정보', sidebar: true },
    { to: '/notifications', label: '쪽지함', sidebar: true },
    { to: '/manager', label: '학원 관리', sidebar: true },
    { to: '/login', label: '로그인' },
    { to: '/register', label: '회원가입' },
    { to: '/reset', label: '비밀번호 찾기' },
];

export const mainNavigation = pages.filter((page) => page.main);
export const studentNavigation = [
    ...mainNavigation,
    ...pages.filter((page) => page.to === '/user' || page.to === '/notifications'),
];

export function currentPage(pathname) {
    const path = pathname.replace(/\/+$/, '') || '/';
    const page = pages.find(({ to }) => path === to || (to !== '/' && path.startsWith(to + '/')));
    const active = page?.children?.find((link) => link.to === path);
    let breadcrumb =
        path === adminLoginPage ? '관리자 로그인' : active?.label || page?.label || '페이지';
    if (page?.to === '/courses' && path !== page.to) {
        breadcrumb = path.includes('/lectures/') ? '강의 시청' : '강좌 상세';
    }
    return { ...page, activeTo: active?.to, breadcrumb };
}
