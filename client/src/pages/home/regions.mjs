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

// 이름은 편집 도구의 표시용이다. 실제 콘텐츠와 연결되는 id, source는 그대로 둔다.
export function regionName({ id, source, label }) {
    if (label) return label;
    if (source) return names[source] + ' 사본 ' + id.slice('custom-'.length);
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

// 원본 데이터는 그대로 두고 메인에서만 숨긴다. 추가한 사본과 자유 영역은 배치에서 뺀다.
export function removeRegion(layout, item) {
    if (item.boxes || item.source) return layout.filter(({ id }) => id !== item.id);
    return replaceRegion({ layout }, { ...item, hidden: true }).layout;
}

export function copyRegion(item, id) {
    const copy = structuredClone({ ...item, id });
    if (!item.boxes) copy.source = item.source ?? item.id;
    return copy;
}

// 숨긴 원본은 겹침 순서를 계산할 때 건너뛴다.
export function layerTargets(layout, index) {
    const visible = layout.map((item, i) => (item.hidden ? -1 : i)).filter((i) => i >= 0);
    const at = visible.indexOf(index);
    return [
        ['맨 뒤로', visible[0]],
        ['한 단계 뒤로', visible[at - 1]],
        ['한 단계 앞으로', visible[at + 1]],
        ['맨 앞으로', visible.at(-1)],
    ];
}
