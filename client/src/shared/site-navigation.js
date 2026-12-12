// 화면 링크만 정의한다. Express API나 React Route를 새로 만드는 설정이 아니다.
const pages = [
    { to: '/', label: '메인', main: true },
    {
        to: '/info',
        label: '소개',
        children: [
            { to: '/info', label: '학원 소개' },
            { to: '/info#qna', label: 'Q&A' },
        ],
        main: true,
        sidebar: true,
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

export function currentPage(pathname) {
    const path = pathname.replace(/\/+$/, '') || '/';
    const page = pages.find(({ to }) => path === to || (to !== '/' && path.startsWith(to + '/')));
    let breadcrumb = page?.label || '페이지';
    if (page?.to === '/courses' && path !== page.to) {
        breadcrumb = path.includes('/lectures/') ? '강의 시청' : '강좌 상세';
    }
    return { ...page, breadcrumb };
}
