import {
    defaultLayout,
    defaultSections,
    maxCustomSections,
    maxRegionTop,
    regionScale,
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

// 기본 영역의 설정만 복제한다. 강좌·공지 글은 계속 권한을 확인하는 목록 API에서 받는다.
export function copyRegion(item, id, sections = defaultSections) {
    const copy = structuredClone({ ...item, id });
    if (item.boxes) return copy;
    const source = item.source ?? item.id;
    copy.source = source;
    if (source === 'intro') copy.data = { from: item.data?.page ?? item.data?.from ?? 'home' };
    else if (!copy.data) {
        copy.data = { [source]: structuredClone(sections[source]) };
        if (source === 'banners') copy.data.autoPlay = sections.autoPlay;
    }
    return copy;
}

// 기본 영역은 배치만 불러오고 내용은 현재 것을 쓴다. 예전 배치가 현재의 공개 제한을 풀지 않게 한다.
export function restoreLayout(saved, current) {
    return saved.map((region) => {
        if (region.boxes || region.data) return region;
        const source = current.find((r) => r.id === (region.source ?? region.id));
        if (!source?.audience || source.audience === 'all') return region;
        const { groupIds, ...item } = region;
        item.audience = source.audience;
        if (source.groupIds) item.groupIds = [...source.groupIds];
        return item;
    });
}

// 예전 공유형 사본도 원본이 바뀌기 전에 그 시점의 값을 복사한다.
export function separateCopies(layout, sections) {
    return layout.map((item) =>
        item.source && !item.data ? copyRegion(item, item.id, sections) : item,
    );
}

// 여러 영역을 이동할 때 공통으로 움직일 수 있는 거리만 사용한다.
export function groupShift(group, dx, dy) {
    const positions = group.map((r) => r.position);
    const x = Math.max(
        ...positions.map((p) => -p.x),
        Math.min(dx, ...positions.map((p) => regionScale - p.x - p.width)),
    );
    const y = Math.max(
        ...positions.map((p) => -p.y),
        Math.min(dy, ...positions.map((p) => maxRegionTop - p.y)),
    );
    return { x, y };
}
export function shifted(item, offset) {
    if (!offset) return item;
    const { position: p } = item;
    const y = p.y + offset.y;
    return { ...item, position: { ...p, x: p.x + offset.x, y, ...(y < 0 && { overlap: true }) } };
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
