import { popupFields } from './page-popups.mjs';
import { maxButtonLength, validateBoxes } from './banner-layout.mjs';
import { validateBannerDesign } from './site-design.mjs';
import { validScroll } from './region-options.mjs';
import {
    checkKeys,
    text,
    regionLabelLimit,
    validateMargins,
    validateRegionLayout,
} from './region-layout.mjs';
import {
    bannerDestination,
    defaultShortcuts,
    shortcutDestination,
    teacherLink,
    validatePhoto,
} from './banner-links.mjs';
export { homeAnchors, destinations, bannerDestination } from './banner-links.mjs';

// 화면과 저장 요청에서 같은 항목·길이·이동 경로를 사용한다.
export const maxBanners = 6;
export const minSeconds = 1;
export const maxSeconds = 300;
export const defaultSeconds = 7;
// 기존 편집 화면의 import 경로는 유지한다.
export {
    minSectionWidth,
    maxSectionHeight,
    maxCustomSections,
    regionScale,
    minFreeWidth,
    maxRegionTop,
    regionZones,
    maxSideMargin,
    validateMargins,
    minRegionWidth,
    minRegionTop,
    validRegionRatio,
} from './region-layout.mjs';

// 배열 순서대로 12칸에 배치한다. 비율·고정 높이를 지정하지 않으면 내용에 맞춰 늘어난다.
export const defaultLayout = [
    { id: 'banners', width: 12, height: 0 },
    { id: 'shortcuts', width: 12, height: 0 },
    { id: 'courses', width: 7, height: 0 },
    { id: 'boards', width: 5, height: 0 },
    { id: 'intro', width: 12, height: 0 },
];
export const sectionsSlug = 'home-sections';
export const sectionsTitle = '메인 영역';
export const homeLayout = {
    label: sectionsTitle,
    requiredIds: defaultLayout.map(({ id }) => id),
    copyData,
    checkCopies,
};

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
    regionLabel: regionLabelLimit,
};
export const defaultSections = {
    banners: [
        {
            kicker: '띵수학 정다움 연구실',
            title: '수학에 생각을',
            accent: '더하다!',
            text: '풀이의 이유를 스스로 설명하는 힘을 기릅니다.',
            button: teacherLink.label,
            to: teacherLink.to,
            image: 'ding-book',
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
            to: '/info/qna',
            image: 'ding-note',
            seconds: defaultSeconds,
            autoAdvance: true,
            newTab: false,
        },
    ],
    autoPlay: true,
    shortcuts: defaultShortcuts,
    courses: { title: '수강 가능 강좌', limit: 2 },
    boards: { title: '공지사항', limit: 4 },
};

export function validSeconds(value) {
    return Number.isInteger(value) && value >= minSeconds && value <= maxSeconds;
}

export function banner(item) {
    checkKeys(item, { ...defaultSections.banners[0], boxes: undefined, design: undefined });
    // 이전에 저장된 배너에는 개별 전환 설정이 없다.
    const { image, seconds = defaultSeconds, autoAdvance = true, newTab = false } = item;
    if (!validSeconds(seconds))
        throw new Error(`표시 시간은 ${minSeconds}~${maxSeconds}초의 정수로 입력하세요.`);
    if (typeof autoAdvance !== 'boolean' || typeof newTab !== 'boolean')
        throw new Error('자동 넘김과 새 탭 설정을 확인하세요.');
    const noLink = item.to === null && item.newTab === false;
    const to = noLink ? null : bannerDestination(item.to, newTab);
    if (!['', 'qna', 'ding-book', 'ding-note', 'none'].includes(image)) validatePhoto(image);
    if (image === 'none' && !item.boxes) throw new Error('배너 객체를 확인하세요.');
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
    if (Object.hasOwn(item, 'design')) result.design = validateBannerDesign(item.design);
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
        to: shortcutDestination(item.to),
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

// source는 종류만 정한다. 사본의 내용도 원본과 똑같은 검증을 거친다.
export function isIntroCopy(slug) {
    return typeof slug === 'string' && /^home-[a-f0-9]{32}$/.test(slug);
}
function copyData(source, data) {
    if (source === 'intro') {
        checkKeys(data, { page: '', from: '' });
        const { page, from } = data;
        if (Object.keys(data).length === 1) {
            if (isIntroCopy(page)) return { page };
            if (from === 'home' || isIntroCopy(from)) return { from };
        }
        throw new Error('학원 안내 사본의 출처를 확인하세요.');
    }
    checkKeys(data, source === 'banners' ? { banners: [], autoPlay: true } : { [source]: null });
    if (source === 'banners') return validateBanners(data);
    if (source === 'shortcuts') return { shortcuts: validateShortcuts(data.shortcuts) };
    return { [source]: list(data[source], listLimits[source]) };
}

function checkCopies(regions) {
    const pages = regions.map((r) => r.data?.page).filter(Boolean);
    if (new Set(pages).size !== pages.length)
        throw new Error('학원 안내 사본은 각자 다른 페이지를 사용해야 합니다.');
}

export function validateLayout(layout) {
    return validateRegionLayout(layout, homeLayout);
}

function validateBanners({ banners, autoPlay }) {
    if (!Array.isArray(banners) || !banners.length || banners.length > maxBanners)
        throw new Error('배너 개수를 확인하세요.');
    if (typeof autoPlay !== 'boolean') throw new Error('자동 넘김 설정을 확인하세요.');
    return {
        banners: banners.map((item, index) => {
            try {
                return banner(item);
            } catch (error) {
                throw new Error(index + 1 + '번 배너 · ' + error.message);
            }
        }),
        autoPlay,
    };
}
function validateShortcuts(shortcuts) {
    if (!Array.isArray(shortcuts) || shortcuts.length !== defaultShortcuts.length)
        throw new Error('바로가기 개수를 확인하세요.');
    const links = shortcuts.map(shortcut);
    if (new Set(links.map((link) => link.to)).size !== links.length)
        throw new Error('바로가기는 같은 메뉴를 중복해서 연결할 수 없습니다.');
    return links;
}

export function validateSections(sections) {
    checkKeys(sections, {
        ...defaultSections,
        popups: undefined,
        layout: undefined,
        margins: undefined,
        headerScroll: undefined,
    });
    return {
        ...validateBanners(sections),
        ...popupFields(sections),
        ...(Object.hasOwn(sections, 'headerScroll') && {
            headerScroll: validScroll(sections.headerScroll),
        }),
        shortcuts: validateShortcuts(sections.shortcuts),
        courses: list(sections.courses, listLimits.courses),
        boards: list(sections.boards, listLimits.boards),
        ...(Object.hasOwn(sections, 'layout') && { layout: validateLayout(sections.layout) }),
        ...(Object.hasOwn(sections, 'margins') && { margins: validateMargins(sections.margins) }),
    };
}
