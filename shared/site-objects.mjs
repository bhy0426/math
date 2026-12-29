import { validateCanvasBoxes } from './page-canvas.mjs';
import { validateRegionParts } from './region-parts.mjs';
import {
    checkKeys,
    regionScale,
    minRegionWidth,
    maxRegionTop,
    maxSectionHeight,
} from './region-layout.mjs';

// 본문이나 회원 데이터는 참조하지 않는다. 화면별로는 배치값만 저장한다.
export const screens = {
    home: '메인',
    search: '검색 결과',
    academy: '학원 소개',
    teacher: '강사 소개',
    qna: 'Q&A',
    courses: '강좌',
    course: '강좌 상세',
    lecture: '강의 시청',
    boards: '공지사항',
    user: '내 정보',
    notifications: '쪽지함',
    login: '학생 로그인',
    register: '회원가입',
    reset: '비밀번호 찾기',
};
export const studyDefaults = {
    pages: ['courses', 'course', 'lecture', 'boards', 'user', 'notifications'],
    place: { slot: 'left', width: 184, top: 0 },
};
export const blockDefaults = {
    pages: ['home'],
    place: { slot: 'before', width: 100, x: 0, top: 0 },
};
export const mainIds = ['home', 'info', 'courses', 'boards'];
export const subIds = ['academy', 'teacher', 'qna'];
export function placementFor(item, screen) {
    if (!item.pages.includes(screen)) return null;
    return item.positions?.[screen] ?? item.place;
}
function requireValue(ok) {
    if (!ok) throw new Error('전역 객체의 설정과 표시할 페이지를 확인하세요.');
}
function keys(value, list) {
    checkKeys(value, Object.fromEntries(list.map((k) => [k, null])), '전역 객체');
}
function subset(value, allowed) {
    requireValue(
        Array.isArray(value) &&
            new Set(value).size === value.length &&
            value.every((k) => allowed.includes(k)),
    );
}
function caption(value) {
    requireValue(
        typeof value === 'string' &&
            !!value.trim() &&
            value.length <= 30 &&
            !/[<>\u0000-\u001f]/.test(value),
    );
}
function menu(value) {
    keys(value, ['main', 'sub', 'trigger']);
    subset(value.main, mainIds);
    subset(value.sub, subIds);
    requireValue(value.main.length > 0 && ['hover', 'click'].includes(value.trigger));
}
function position(pos, study) {
    const bounded = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
    if (pos?.slot === 'free') {
        keys(pos, ['slot', 'x', 'y', 'width', 'height', ...(study ? ['side', 'rail'] : [])]);
        requireValue(
            bounded(pos.width, minRegionWidth({ wide: true }), regionScale) &&
                bounded(pos.x, 0, regionScale - pos.width) &&
                bounded(pos.y, 0, maxRegionTop) &&
                bounded(pos.height, 48, maxSectionHeight),
        );
        if (study)
            requireValue(['left', 'right'].includes(pos.side) && bounded(pos.rail, 140, 320));
        return;
    }
    keys(pos, study ? ['slot', 'width', 'top'] : ['slot', 'width', 'top', 'x']);
    requireValue(bounded(pos.top, 0, 600));
    if (study) requireValue(['left', 'right'].includes(pos.slot) && bounded(pos.width, 140, 320));
    else
        requireValue(
            ['before', 'after', 'top', 'bottom'].includes(pos.slot) &&
                bounded(pos.width, 15, 100) &&
                bounded(pos.x, 0, 100 - pos.width),
        );
}
function placement(value, study) {
    subset(value.pages, Object.keys(screens));
    position(value.place, study);
    if (value.positions !== undefined) {
        keys(value.positions, Object.keys(screens));
        Object.values(value.positions).forEach((pos) => position(pos, study));
    }
}
function surface(item, kind) {
    const block = kind === 'block',
        study = kind === 'study';
    keys(item, [
        'boxes',
        ...(block ? ['id', 'name'] : ['parts']),
        ...(study ? ['mobile'] : []),
        ...(study || block ? ['pages', 'place', 'positions'] : []),
        ...(kind === 'brand' ? [] : ['background']),
    ]);
    if (item.background !== undefined)
        requireValue(
            typeof item.background === 'string' && /^#[a-f0-9]{6}$/i.test(item.background),
        );
    if (study || block) placement(item, study);
    if (study && item.mobile !== undefined) requireValue(typeof item.mobile === 'boolean');
    if (block) {
        requireValue(typeof item.id === 'string' && /^block-[a-z0-9-]{1,40}$/.test(item.id));
        caption(item.name);
    } else if (item.parts !== undefined) validateRegionParts(item.parts);
    return {
        ...item,
        ...((block || item.boxes !== undefined) && { boxes: validateCanvasBoxes(item.boxes) }),
    };
}
export function validateSiteObjects(input) {
    keys(input, ['menu', 'brand', 'dropdown', 'footer', 'study', 'blocks']);
    const doc = { ...input };
    if (doc.menu !== undefined) menu(doc.menu);
    for (const kind of ['brand', 'dropdown', 'footer', 'study'])
        if (doc[kind] !== undefined) doc[kind] = surface(doc[kind], kind);
    if (doc.blocks !== undefined) {
        requireValue(Array.isArray(doc.blocks) && doc.blocks.length <= 8);
        doc.blocks = doc.blocks.map((item) => surface(item, 'block'));
        requireValue(new Set(doc.blocks.map((x) => x.id)).size === doc.blocks.length);
    }
    return doc;
}
