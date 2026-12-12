import { maxButtonLength, validateBoxes } from './banner-layout.mjs';

// 화면과 저장 요청에서 같은 항목·길이·이동 경로를 사용한다.
export const maxBanners = 6;
export const minSeconds = 1;
export const maxSeconds = 300;
export const defaultSeconds = 7;
export const homeAnchors = [
    { to: '#shortcuts', label: '바로가기' },
    { to: '#courses', label: '수강 가능 강좌' },
    { to: '#boards', label: '공지사항' },
    { to: '#intro', label: '학원 안내' },
];
export const listLimits = { courses: 4, boards: 6 };
export const textLimits = {
    kicker: 26,
    title: 16,
    accent: 16,
    text: 56,
    button: maxButtonLength,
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
            seconds: defaultSeconds,
            autoAdvance: true,
            newTab: false,
        },
        {
            kicker: '수학 질문과 답변',
            title: '풀이가 막힐 때,',
            accent: 'Q&A에서 질문하세요',
            text: '모르는 문제와 시도한 풀이를 함께 남겨 보세요.',
            button: '질문하러 가기',
            to: '/info#qna',
            image: 'qna',
            seconds: defaultSeconds,
            autoAdvance: true,
            newTab: false,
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

// 바로가기는 기존 메뉴만, 배너는 메인 내 위치·상세 화면·외부 HTTPS 주소도 허용한다.
export function bannerDestination(to) {
    if (typeof to !== 'string' || /[\s\\\p{Cc}\p{Cf}<>"]/u.test(to))
        throw new Error('공백이나 제어 문자 없이 이동 주소를 입력하세요.');
    if (homeAnchors.some((anchor) => anchor.to === to)) return to;
    if (to.startsWith('/')) {
        const detail =
            to.match(/^\/courses\/([1-9]\d*)(?:\/lectures\/([1-9]\d*))?$/) ||
            to.match(/^\/boards\?boardId=([1-9]\d*)$/);
        if (detail && detail.slice(1).every((id) => !id || Number.isSafeInteger(Number(id))))
            return to;
        return destination(to);
    }
    if (!/^https:\/\/[^/?#@]+(?:[/?#]|$)/.test(to) || !URL.canParse(to))
        throw new Error('외부 링크는 로그인 정보가 없는 https:// 주소를 입력하세요.');
    return to;
}

export function validSeconds(value) {
    return Number.isInteger(value) && value >= minSeconds && value <= maxSeconds;
}

function banner(item) {
    checkKeys(item, { ...defaultSections.banners[0], boxes: undefined });
    // 이전에 저장된 배너에는 개별 전환 설정이 없다.
    const { image, seconds = defaultSeconds, autoAdvance = true, newTab = false } = item;
    if (!validSeconds(seconds))
        throw new Error(`표시 시간은 ${minSeconds}~${maxSeconds}초의 정수로 입력하세요.`);
    if (typeof autoAdvance !== 'boolean' || typeof newTab !== 'boolean')
        throw new Error('자동 넘김과 새 탭 설정을 확인하세요.');
    const to = bannerDestination(item.to);
    if (newTab && to.startsWith('#')) throw new Error('메인 안에서는 같은 탭에서 이동하세요.');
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
    const result = {
        kicker: text(item.kicker, textLimits.kicker, true),
        title: text(item.title, textLimits.title),
        accent: text(item.accent, textLimits.accent, true),
        text: text(item.text, textLimits.text, true),
        button: text(item.button, textLimits.button),
        to,
        image,
        seconds,
        autoAdvance,
        newTab,
    };
    // 상자가 없는 기존 배너는 원래의 반응형 배치를 그대로 사용한다.
    if (Object.hasOwn(item, 'boxes')) {
        result.boxes = validateBoxes(item.boxes, item.button);
        result.button = item.button;
    }
    return result;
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
        banners: banners.map((item, index) => {
            try {
                return banner(item);
            } catch (error) {
                throw new Error(`${index + 1}번 배너 · ${error.message}`);
            }
        }),
        autoPlay,
        shortcuts: links,
        courses: list(courses, listLimits.courses),
        boards: list(boards, listLimits.boards),
    };
}
