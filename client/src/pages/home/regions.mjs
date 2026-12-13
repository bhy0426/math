import {
    defaultLayout,
    maxCustomSections,
    minSectionWidth,
    maxSectionHeight,
    validateSections,
} from '../../../../shared/home-sections.mjs';

const names = {
    banners: '배너',
    shortcuts: '바로가기',
    courses: '강좌 목록',
    boards: '공지 목록',
    intro: '학원 안내',
};

export function regionName(id) {
    return names[id] ?? '자유 영역 ' + id.slice('custom-'.length);
}

export function nextRegionId(layout) {
    for (let n = 1; n <= maxCustomSections; n++) {
        const id = 'custom-' + n;
        if (!layout.some((item) => item.id === id)) return id;
    }
    return null;
}

export function replaceRegion(sections, region) {
    const layout = sections.layout ?? defaultLayout;
    return { ...sections, layout: layout.map((item) => (item.id === region.id ? region : item)) };
}

export function moveRegion(layout, from, to) {
    if (from === to || !layout[from] || !layout[to]) return layout;
    const next = [...layout];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
}

export function regionSize(width, height) {
    return {
        width: Math.max(minSectionWidth, Math.min(12, Math.round(width))),
        height: Math.max(0, Math.min(maxSectionHeight, Math.round(height))),
    };
}

export function homeRequest(sections, revision) {
    return {
        title: '메인 영역',
        content: JSON.stringify(validateSections(sections)),
        revision,
        status: 'publish',
    };
}
