import {
    maxCustomSections,
    maxRegionTop,
    regionScale,
    minSectionWidth,
    maxSectionHeight,
} from '../../../../shared/region-layout.mjs';

export function nextRegionId(layout) {
    for (let n = 1; n <= maxCustomSections; n++) {
        const id = 'custom-' + n;
        if (!layout.some((item) => item.id === id)) return id;
    }
    return null;
}

export function replaceRegion(sections, region, defaultLayout) {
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

// 원본 데이터는 그대로 두고 페이지에서만 숨긴다. 추가한 사본과 자유 영역은 배치에서 뺀다.
export function removeRegion(layout, item) {
    if (item.boxes || item.source) return layout.filter(({ id }) => id !== item.id);
    return replaceRegion({ layout }, { ...item, hidden: true }).layout;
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

// 기본 영역의 순서와 크기는 각 페이지의 정의 한 곳에서 읽는다.
// 숨김과 공개 제한은 꾸밈까지 지울 때도 유지한다.
export function initialLayout(defaults, layout, clearDecoration = false) {
    const remaining = new Map(layout.map((item) => [item.id, item]));
    function automatic({ position, fixed, ratio, ...item }, size) {
        return { ...item, ...size };
    }
    const result = defaults.map((base) => {
        const item = remaining.get(base.id);
        remaining.delete(base.id);
        if (!clearDecoration) return automatic(item, base);
        const region = { ...base };
        for (const key of ['hidden', 'audience', 'groupIds']) {
            if (Object.hasOwn(item, key)) region[key] = item[key];
        }
        return region;
    });
    if (!clearDecoration) {
        for (const item of remaining.values())
            result.push(automatic(item, { width: 12, height: 0 }));
    }
    return result;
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
