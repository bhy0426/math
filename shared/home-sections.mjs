// 화면과 저장 요청에서 같은 항목·길이·이동 경로를 사용한다.
export const maxBanners = 6;
export const listLimits = { courses: 4, boards: 6 };
export const textLimits = {
    kicker: 26,
    title: 16,
    accent: 16,
    text: 56,
    button: 14,
    shortcutLabel: 10,
    shortcutText: 24,
    listTitle: 16,
};
export const defaultSections = {
    banners: [
        {
            kicker: '예비 고1을 위한 수학',
            title: '고등 수학의 첫걸음,',
            accent: '공통수학 1',
            text: '다항식부터 행렬까지, 핵심 개념과 대표 유형을 한 번에.',
            button: '강좌 살펴보기',
            to: '/courses',
            image: '',
        },
        {
            kicker: '수학 질문과 답변',
            title: '풀이가 막힐 때,',
            accent: 'Q&A에서 질문하세요',
            text: '모르는 문제와 시도한 풀이를 함께 남겨 보세요.',
            button: '질문하러 가기',
            to: '/info#qna',
            image: 'qna',
        },
    ],
    autoPlay: true,
    shortcuts: [
        { to: '/info', label: '학원 소개', text: '수업 방식과 교육 방향' },
        { to: '/courses', label: '강좌 찾기', text: '수강 가능한 강좌 보기' },
        { to: '/info#qna', label: '질문과 답변', text: '궁금한 내용 질문하기' },
        { to: '/boards', label: '공지사항', text: '학원 소식과 일정 확인' },
    ],
    courses: { title: '수강 가능 강좌', limit: 2 },
    boards: { title: '공지사항', limit: 4 },
};
export const destinations = defaultSections.shortcuts.map(({ to, label }) => ({ to, label }));

function checkKeys(value, example) {
    if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        Object.keys(value).some((key) => !Object.hasOwn(example, key))
    )
        throw new Error('메인 영역의 설정 항목을 확인하세요.');
}

function text(value, max, optional = false) {
    if (typeof value !== 'string' || /[<>\u0000-\u001f]/.test(value))
        throw new Error('문구에는 한 줄의 일반 텍스트만 입력하세요.');
    const trimmed = value.trim();
    if (!optional && !trimmed) throw new Error('필수 문구를 입력하세요.');
    if (trimmed.length > max) throw new Error('문구가 입력 가능한 글자 수를 넘었습니다.');
    return trimmed;
}

function destination(to) {
    if (!destinations.some((item) => item.to === to))
        throw new Error('기존 학원 메뉴에서 이동할 곳을 선택하세요.');
    return to;
}

function banner(item) {
    checkKeys(item, defaultSections.banners[0]);
    const { image } = item;
    if (image !== '' && image !== 'qna') {
        const upload = /^\/api\/pages\/media\/[\da-f-]{36}\.(jpg|png|webp|gif)$/;
        const legacy = /^\/wp-content\/uploads\/[^?#\\]+\.(avif|gif|jpe?g|png|webp)$/i;
        if (
            typeof image !== 'string' ||
            image.length > 512 ||
            /\/\.|%2e|%2f|%5c|[\u0000-\u001f]/i.test(image) ||
            (!upload.test(image) && !legacy.test(image))
        )
            throw new Error('기본 이미지나 사진 보관함의 파일을 선택하세요.');
    }
    return {
        kicker: text(item.kicker, textLimits.kicker, true),
        title: text(item.title, textLimits.title),
        accent: text(item.accent, textLimits.accent, true),
        text: text(item.text, textLimits.text, true),
        button: text(item.button, textLimits.button),
        to: destination(item.to),
        image,
    };
}

function shortcut(item) {
    checkKeys(item, defaultSections.shortcuts[0]);
    return {
        to: destination(item.to),
        label: text(item.label, textLimits.shortcutLabel),
        text: text(item.text, textLimits.shortcutText, true),
    };
}

function list(item, max) {
    checkKeys(item, defaultSections.courses);
    if (!Number.isInteger(item.limit) || item.limit < 1 || item.limit > max)
        throw new Error('목록에 표시할 개수를 확인하세요.');
    return { title: text(item.title, textLimits.listTitle), limit: item.limit };
}

export function validateSections(sections) {
    checkKeys(sections, defaultSections);
    const { banners, autoPlay, shortcuts, courses, boards } = sections;
    if (!Array.isArray(banners) || !banners.length || banners.length > maxBanners)
        throw new Error('배너 개수를 확인하세요.');
    if (typeof autoPlay !== 'boolean') throw new Error('자동 넘김 설정을 확인하세요.');
    if (!Array.isArray(shortcuts) || shortcuts.length !== destinations.length)
        throw new Error('바로가기 개수를 확인하세요.');
    const links = shortcuts.map(shortcut);
    if (new Set(links.map((link) => link.to)).size !== links.length)
        throw new Error('바로가기는 같은 메뉴를 중복해서 연결할 수 없습니다.');
    return {
        banners: banners.map(banner),
        autoPlay,
        shortcuts: links,
        courses: list(courses, listLimits.courses),
        boards: list(boards, listLimits.boards),
    };
}
