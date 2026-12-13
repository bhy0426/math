import { maxButtonLength, validateBoxes } from './banner-layout.mjs';
import { validateCanvasBoxes } from './page-canvas.mjs';
import {
    bannerDestination,
    defaultShortcuts,
    shortcutDestination,
    validatePhoto,
} from './banner-links.mjs';
export { homeAnchors, destinations, bannerDestination } from './banner-links.mjs';

// 화면과 저장 요청에서 같은 항목·길이·이동 경로를 사용한다.
export const maxBanners = 6;
export const minSeconds = 1;
export const maxSeconds = 300;
export const defaultSeconds = 7;
export const minSectionWidth = 4;
export const maxSectionHeight = 1200;
export const maxCustomSections = 8;
// 자유 배치에서는 가로 위치와 너비를 화면 폭의 1/10000 단위로, 세로 위치는 px로 저장한다.
export const regionScale = 10000;
export const minFreeWidth = 2500;
export const maxRegionTop = 30000;
// 배열 순서대로 12칸에 배치한다. 높이 0은 내용에 맞춰 자동으로 늘어난다.
export const defaultLayout = [
    { id: 'banners', width: 12, height: 0 },
    { id: 'shortcuts', width: 12, height: 0 },
    { id: 'courses', width: 7, height: 0 },
    { id: 'boards', width: 5, height: 0 },
    { id: 'intro', width: 12, height: 0 },
];
const customIds = new Set(Array.from({ length: maxCustomSections }, (_, i) => 'custom-' + (i + 1)));
const regionKeys = { id: '', width: 12, height: 0, frame: undefined, position: undefined };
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
    shortcuts: defaultShortcuts,
    courses: { title: '수강 가능 강좌', limit: 2 },
    boards: { title: '공지사항', limit: 4 },
};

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
    const noLink = item.to === null && item.newTab === false;
    const to = noLink ? null : bannerDestination(item.to, newTab);
    if (image !== '' && image !== 'qna') validatePhoto(image);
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

function validatePosition(position) {
    checkKeys(position, { x: 0, y: 0, width: regionScale });
    const { x, y, width } = position;
    if (![x, y, width].every(Number.isInteger))
        throw new Error('영역의 좌표와 너비는 정수로 입력하세요.');
    if (x < 0 || width < minFreeWidth || x + width > regionScale) {
        const minPercent = (minFreeWidth / regionScale) * 100;
        throw new Error(`영역 너비를 ${minPercent}% 이상으로 설정하고 화면 안에 배치하세요.`);
    }
    if (y < 0 || y > maxRegionTop)
        throw new Error(`영역의 세로 위치는 0~${maxRegionTop}px로 설정하세요.`);
    return { x, y, width };
}

function validateRegion(item) {
    const custom = customIds.has(item?.id);
    checkKeys(item, custom ? { ...regionKeys, boxes: undefined } : regionKeys);
    const { id, width, height, frame } = item;
    if (!custom && !defaultLayout.some((area) => area.id === id))
        throw new Error('등록되지 않은 메인 영역입니다.');
    if (!Number.isInteger(width) || width < minSectionWidth || width > 12)
        throw new Error(`영역 너비는 ${minSectionWidth}~12칸으로 설정하세요.`);
    if (!Number.isInteger(height) || height < 0 || height > maxSectionHeight)
        throw new Error(`최소 높이는 0~${maxSectionHeight}px로 설정하세요.`);
    const region = { id, width, height };
    if (Object.hasOwn(item, 'position')) region.position = validatePosition(item.position);
    if (Object.hasOwn(item, 'frame')) {
        if (!['line', 'paper', 'accent'].includes(frame))
            throw new Error('사용할 수 없는 영역 프레임입니다.');
        region.frame = frame;
    }
    if (custom) region.boxes = validateCanvasBoxes(item.boxes);
    return region;
}

export function validateLayout(layout) {
    if (!Array.isArray(layout) || layout.length > defaultLayout.length + maxCustomSections)
        throw new Error(`자유 영역은 최대 ${maxCustomSections}개까지 추가할 수 있습니다.`);
    const regions = layout.map(validateRegion);
    const ids = new Set(regions.map((area) => area.id));
    if (ids.size !== regions.length || defaultLayout.some((area) => !ids.has(area.id)))
        throw new Error('중복되거나 누락된 메인 영역을 확인하세요.');
    const positioned = regions.filter((area) => area.position).length;
    if (positioned > 0 && positioned !== regions.length)
        throw new Error('모든 영역에 같은 배치 방식을 사용하세요.');
    // 자유 배치에서 겹치는 영역은 배열의 뒤쪽이 위에 오므로 저장 순서를 보존한다.
    return regions;
}

export function validateSections(sections) {
    checkKeys(sections, { ...defaultSections, layout: undefined });
    const { banners, autoPlay, shortcuts, courses, boards } = sections;
    if (!Array.isArray(banners) || !banners.length || banners.length > maxBanners)
        throw new Error('배너 개수를 확인하세요.');
    if (typeof autoPlay !== 'boolean') throw new Error('자동 넘김 설정을 확인하세요.');
    if (!Array.isArray(shortcuts) || shortcuts.length !== defaultShortcuts.length)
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
        ...(Object.hasOwn(sections, 'layout') && { layout: validateLayout(sections.layout) }),
    };
}
