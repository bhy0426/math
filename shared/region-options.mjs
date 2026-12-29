import { background, check, choice, color, number } from './object-design.mjs';

// 페이지 편집기와 저장 API가 허용하는 값은 한 곳에서 관리한다.
export const regionTags = ['div', 'header', 'nav', 'section', 'article', 'aside', 'footer'];
export const scrollModes = ['flow', 'pin', 'reveal'];
export const entranceEffects = ['none', 'fade', 'rise', 'slide', 'zoom', 'wipe'];
export const audiences = ['all', 'members', 'groups'];
export const optionKeys = {
    audience: undefined,
    groupIds: undefined,
    tag: undefined,
    scroll: undefined,
    gap: undefined,
    effect: undefined,
    duration: undefined,
    interaction: undefined,
};

// 목록과 입력 폼이 들어가는 영역은 내용·투명도 대신 외관만 바꾼다.
export const noteLimit = 120;
export const zoomRange = [95, 105];
export const regionShadows = {
    none: '없음',
    soft: '은은하게',
    raised: '살짝 띄우기',
    deep: '깊게',
};
const appearance = (value) =>
    check(value, {
        bg: background,
        borderColor: color,
        shadow: choice(...Object.keys(regionShadows)),
        zoom: number(...zoomRange),
    });
const reactions = {
    base: appearance,
    hover: appearance,
    active: appearance,
    selected: appearance,
    transition: number(0, 2000),
    note: (s) =>
        typeof s === 'string' &&
        !!s.trim() &&
        s.length <= noteLimit &&
        !/[<>\p{Cc}\u2028\u2029]/u.test(s),
};

export function validScroll(value) {
    if (!scrollModes.includes(value)) throw new Error('스크롤 방식을 확인하세요.');
    return value;
}

function visibleTo({ audience, groupIds }) {
    if (audience !== undefined && !audiences.includes(audience))
        throw new Error('영역의 표시 대상을 확인하세요.');
    if (audience !== 'groups') {
        if (groupIds !== undefined) throw new Error('그룹 공개일 때만 그룹을 선택하세요.');
        return audience ? { audience } : {};
    }
    if (
        !Array.isArray(groupIds) ||
        !groupIds.length ||
        !groupIds.every((id) => Number.isSafeInteger(id) && id > 0)
    )
        throw new Error('표시할 회원 그룹을 한 개 이상 선택하세요.');
    return { audience, groupIds: [...new Set(groupIds)] };
}

export function regionOptions(item) {
    const options = visibleTo(item);
    const { tag, scroll, gap, effect, duration } = item;
    if (tag !== undefined) {
        if (!regionTags.includes(tag)) throw new Error('사용할 수 없는 영역 태그입니다.');
        options.tag = tag;
    }
    if (scroll !== undefined) options.scroll = validScroll(scroll);
    if (gap !== undefined) {
        if (!Number.isInteger(gap) || gap < 0 || gap > 240)
            throw new Error('상단 간격은 0~240px로 입력하세요.');
        options.gap = gap;
    }
    if (effect !== undefined) {
        if (!entranceEffects.includes(effect)) throw new Error('등장 효과를 확인하세요.');
        options.effect = effect;
    }
    if (duration !== undefined) {
        if (!Number.isInteger(duration) || duration < 150 || duration > 2000)
            throw new Error('효과 시간은 150~2000ms로 입력하세요.');
        options.duration = duration;
    }
    if (item.interaction !== undefined) {
        const value = item.interaction;
        if (!check(value, reactions) || Object.keys(value).every((key) => key === 'transition'))
            throw new Error('영역 반응과 추가 안내 문구를 확인하세요.');
        options.interaction = value;
    }
    return options;
}
