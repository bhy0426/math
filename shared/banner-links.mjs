// 배너와 상자의 링크는 같은 기준으로 검사한다. 바로가기는 기존 메뉴만 사용한다.
export const homeAnchors = [
    { to: '#shortcuts', label: '바로가기' },
    { to: '#courses', label: '수강 가능 강좌' },
    { to: '#boards', label: '공지사항' },
    { to: '#intro', label: '학원 안내' },
];
export const defaultShortcuts = [
    { to: '/info', label: '학원 소개', text: '수업 방식과 교육 방향' },
    { to: '/courses', label: '강좌 찾기', text: '수강 가능한 강좌 보기' },
    { to: '/info/qna', label: '질문과 답변', text: '궁금한 내용 질문하기' },
    { to: '/boards', label: '공지사항', text: '학원 소식과 일정 확인' },
];
export const teacherLink = { to: '/info/teacher', label: '강사 소개' };
export const destinations = [
    ...defaultShortcuts.map(({ to, label }) => ({ to, label })),
    teacherLink,
];

// 주소가 바뀐 메뉴. 이미 저장된 옛 주소도 새 주소로 연결한다.
const movedLinks = { '/info#qna': '/info/qna' };
export function currentLink(to) {
    return movedLinks[to] ?? to;
}

// 메인 외의 위치는 기존 메뉴에 등록된 경로와 구간만 사용한다.
export function pageAnchors(pathname) {
    if (pathname === '/') return homeAnchors;
    return destinations.filter(({ to }) => to.startsWith(pathname + '#'));
}

// 기존 #courses 같은 값은 어느 페이지에 붙여 넣어도 메인 위치를 가리킨다.
export function canvasTarget(to) {
    return homeAnchors.some((anchor) => anchor.to === to) ? '/' + to : currentLink(to);
}

export function shortcutDestination(to) {
    const link = currentLink(to);
    if (!destinations.some((item) => item.to === link))
        throw new Error('기존 학원 메뉴에서 이동할 곳을 선택하세요.');
    return link;
}

export function bannerDestination(to, newTab = false) {
    if (typeof to !== 'string' || /[\s\\\p{Cc}\p{Cf}<>"]/u.test(to))
        throw new Error('공백이나 제어 문자 없이 이동 주소를 입력하세요.');
    if (homeAnchors.some((anchor) => anchor.to === to)) {
        if (newTab) throw new Error('메인 안에서는 같은 탭에서 이동하세요.');
        return to;
    }
    if (to.startsWith('/')) {
        const detail =
            to.match(/^\/courses\/([1-9]\d*)(?:\/lectures\/([1-9]\d*))?$/) ||
            to.match(/^\/boards\?boardId=([1-9]\d*)$/);
        if (detail && detail.slice(1).every((id) => !id || Number.isSafeInteger(Number(id))))
            return to;
        return shortcutDestination(to);
    }
    if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/.test(to) || !URL.canParse(to))
        throw new Error('외부 링크는 로그인 정보가 없는 https:// 주소를 입력하세요.');
    return to;
}

// 배경과 사진 상자 모두 사진 보관함 원본 또는 이관한 사진 경로만 허용한다.
export function validatePhoto(image) {
    const upload =
        /^\/api\/pages\/media\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.(jpg|png|webp|gif)$/;
    const legacy = /^\/wp-content\/uploads\/[^?#\\]+\.(avif|gif|jpe?g|png|webp)$/i;
    if (
        typeof image !== 'string' ||
        image.length > 512 ||
        /\/\.|%2e|%2f|%5c|[\u0000-\u001f]/i.test(image) ||
        (!upload.test(image) && !legacy.test(image))
    )
        throw new Error('사진 보관함에서 이미지를 선택하세요.');
}
