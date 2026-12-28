import { marks, snapAxis } from '../alignment.mjs';
import {
    regionScale,
    minRegionTop,
    minRegionWidth,
    maxRegionTop,
    maxSectionHeight,
} from '../../../../shared/region-layout.mjs';

import { bandItem, lastTop, legacyFree, zoneBox } from './zones.mjs';
const clamp = (n, min, max) => Math.round(Math.max(min, Math.min(max, n)));
const measure = (pixels, pageWidth) => (pixels / pageWidth) * regionScale;
export const percent = (value) => (value * 100) / regionScale;

// 가로는 본문 폭의 비율, 세로는 글과 목록의 높이에 맞춰 px 단위로 저장한다.
export function place(item, patch, box, height = 0) {
    const { x, y, width } = { ...item.position, ...patch };
    const w = clamp(width, minRegionWidth(item.position), regionScale);
    const movingAcrossBands = legacyFree(item.position) && (y < 0 || Number.isFinite(box?.bottom));
    return {
        ...item,
        position: {
            ...item.position,
            ...(movingAcrossBands && { overlap: true }),
            x: clamp(x, 0, regionScale - w),
            y: clamp(
                y,
                box?.minY ?? minRegionTop(item.position),
                box ? lastTop(box, height) : maxRegionTop,
            ),
            width: w,
        },
    };
}

export function dragFree(start, dx, dy) {
    const { item, pageWidth, resize } = start;
    const { x, y, width } = item.position;
    const shift = measure(dx, pageWidth);
    if (resize ? item.position.lockSize : item.position.lockMove) return item;
    // 전체 폭을 옆으로 끌면 반대쪽 끝을 본문 안에 붙여 둔다. 세로 드래그의 손떨림은 무시한다.
    if (
        !resize &&
        !item.position.lockSize &&
        !item.position.zone &&
        !item.position.overlap &&
        width === regionScale &&
        Math.abs(dx) >= 5
    ) {
        return place(
            item,
            {
                x: Math.max(0, shift),
                y: y + dy,
                width: regionScale - Math.abs(shift),
            },
            start.box,
            start.height,
        );
    }
    if (!resize) return place(item, { x: x + shift, y: y + dy }, start.box, start.height);
    return resizeFree(start, dx, dy);
}

// 반대편 변을 기준으로 크기를 바꾼다. 잠금 시 모서리는 변화가 큰 축을 따른다.
function resizeFree({ item, pageWidth, height, edge, box }, dx, dy) {
    if (item.position.lockSize || (item.position.lockMove && /[nw]/.test(edge ?? ''))) return item;
    const { x, y, width } = item.position;
    const minFreeWidth = minRegionWidth(item.position);
    // 축 정보가 없는 자동 높이 조작은 직접 변을 잡지 않은 경우다.
    if (!edge && !dy && !item.ratio)
        return place(item, { width: Math.min(regionScale - x, width + measure(dx, pageWidth)) });
    edge ??= 'se';
    const left = edge.includes('w'),
        top = edge.includes('n');
    const horizontal = left || edge.includes('e'),
        vertical = top || edge.includes('s');
    const deltaX = horizontal ? (left ? -dx : dx) : 0;
    const deltaY = vertical ? (top ? -dy : dy) : 0;
    const maxWidth = left ? x + width : regionScale - x;
    const maxHeight = Math.max(
        1,
        Math.min(
            maxSectionHeight,
            top
                ? y + height - (box?.minY ?? minRegionTop(item.position))
                : (box?.bottom ?? Infinity) - y,
        ),
    );
    let w = width + measure(deltaX, pageWidth);
    let h = height + deltaY;
    if (item.ratio) {
        const ratio = item.ratio[0] / item.ratio[1];
        if (!horizontal || Math.abs(deltaY * ratio) > Math.abs(deltaX))
            w = measure(h * ratio, pageWidth);
        w = clamp(w, minFreeWidth, Math.min(maxWidth, measure(maxHeight * ratio, pageWidth)));
        h = ((w / regionScale) * pageWidth) / ratio;
    } else {
        w = clamp(w, minFreeWidth, maxWidth);
        if (vertical) h = clamp(h, Math.min(48, maxHeight), maxHeight);
    }
    const next = place(
        item,
        {
            width: w,
            x: left ? x + width - w : x,
            y: top ? y + height - h : y,
        },
        box,
        h,
    );
    if (!item.ratio && (vertical || (!item.fixed && w !== width))) {
        next.height = clamp(h, 1, maxSectionHeight);
        next.fixed = true;
    }
    return next;
}

// 처음 전환할 때 도구를 제외한 실제 화면을 한 번만 측정한다.
export function captureLayout(grid, layout) {
    grid.classList.add('measuring');
    try {
        const page = grid.getBoundingClientRect();
        return layout.map((item) => {
            if (item.hidden) return { ...item, position: { x: 0, y: 0, width: regionScale } };
            const box = grid
                .querySelector('[data-region="' + item.id + '"]')
                .getBoundingClientRect();
            return place(item, {
                x: measure(box.left - page.left, page.width),
                y: box.top - page.top,
                width: measure(box.width, page.width),
            });
        });
    } finally {
        grid.classList.remove('measuring');
    }
}

// 자동 배치에서 드래그를 위해 측정한 값은 위치·크기·순서를 바꿀 때만 저장한다.
export function layoutForSave(next, measured) {
    const unchanged =
        measured?.length === next.length &&
        next.every(
            (item, i) =>
                item.id === measured[i].id &&
                JSON.stringify(item.position) === JSON.stringify(measured[i].position),
        );
    return unchanged ? next.map(({ position, ...item }) => item) : next;
}

export function newPosition(layout, grid) {
    // 모바일은 한 열로 표시하므로 그 화면 높이를 PC 배치에 반영하지 않는다.
    const bottom = window.matchMedia('(max-width: 980px)').matches
        ? Math.max(...layout.map((item) => item.position.y + Math.max(400, item.height)))
        : grid.getBoundingClientRect().height - parseFloat(getComputedStyle(grid).paddingBottom);
    return {
        x: 0,
        zone: 'main',
        y: clamp(bottom + 36, 0, maxRegionTop),
        width: regionScale,
        ...(layout[0].position.wide && { wide: true }),
    };
}

// 저장된 자리가 비었으면 그대로 복원한다. 초기 좌표가 배너 등과 겹치면 본문 끝에 놓는다.
export function restoreRegion(layout, id, grid, measured) {
    return layout.map((item) => {
        if (item.id !== id || !item.hidden) return item;
        const { hidden, ...visible } = item;
        const pos = item.position;
        if (measured || !pos || (pos.zone && pos.zone !== 'main')) return visible;
        const occupied = layout.some((other) => {
            const at = other.position;
            if (other.hidden || (at.zone && at.zone !== 'main')) return false;
            if (at.x >= pos.x + pos.width || at.x + at.width <= pos.x) return false;
            const height = grid.querySelector('[data-region="' + other.id + '"]')?.offsetHeight;
            return (
                at.y < pos.y + Math.max(item.height, 1) && at.y + (height || other.height) > pos.y
            );
        });
        if (occupied) visible.position = { ...pos, y: newPosition(layout, grid).y };
        return visible;
    });
}

// 영역을 화면에 그리는 순서를 정한다.
// 넓은 화면은 좌표로 배치하지만, 좁은 화면은 그린 순서대로 세로로 쌓는다.
// 그래서 넓은 화면에서 보이는 순서(위 → 아래)대로 그려야 좁은 화면에서도 같은 순서가 된다.
// 높이(y)가 같으면 원래 목록 순서를 따른다. index는 원래 목록의 번호로, 편집과 겹침 순서에 쓴다.
export function visualOrder(layout) {
    const entries = layout.map((item, index) => ({ item, index }));
    if (!layout[0]?.position) return entries; // 자동 정렬 배치는 목록 순서가 곧 화면 순서다
    const top = (entry) => entry.item.position?.y ?? Number.MAX_SAFE_INTEGER;
    const band = ({ item }) =>
        item.position?.zone === 'header' ? -1 : item.position?.zone === 'footer' ? 1 : 0;
    return entries.sort((a, b) => band(a) - band(b) || top(a) - top(b) || a.index - b.index);
}

export function regionStyle(item, index, page) {
    const style = { '--span': item.width, '--height': item.height + 'px' };
    if (item.ratio) style['--ratio'] = item.ratio.join(' / ');
    if (!item.position) return style;
    const { x, y, width } = item.position;
    const box = page && zoneBox(page, item.position);
    const bounded = bandItem(item.position) && box;
    const top = bounded
        ? Math.min(y, Math.max(0, box.bottom - Math.min(item.fixed ? item.height : 48, box.bottom)))
        : Math.max(box?.minY ?? 0, y);
    const relative = box && (item.position.zone || item.position.overlap);
    return {
        ...style,
        '--left': relative ? box.left + (box.width * x) / regionScale + 'px' : percent(x) + '%',
        '--top': top + Math.min(0, box?.top ?? 0) + 'px',
        '--width': relative ? (box.width * width) / regionScale + 'px' : percent(width) + '%',
        ...(bounded && { '--available': box.bottom - top + 'px' }),
        '--layer': index + 1,
    };
}

// 우클릭한 지점을 본문 좌표로 바꾼다. 원본 크기를 유지할 수 있는 범위로만 이동한다.
export function pastePosition(grid, clientX, clientY) {
    const rect = grid.getBoundingClientRect();
    return { x: measure(clientX - rect.left, rect.width), y: clientY - rect.top };
}

// 같은 화면에서 좌우 공간을 열 때 기존 위치와 폭이 튀지 않도록 새 기준에 맞춰 환산한다.
export function changeRange(grid, layout) {
    const wide = !layout[0].position.wide;
    const before = grid.getBoundingClientRect();
    const custom = grid.classList.contains('custom-margins');
    grid.classList.remove('custom-margins');
    grid.classList.toggle('wide-grid', wide);
    const after = grid.getBoundingClientRect();
    grid.classList.toggle('wide-grid', !wide);
    grid.classList.toggle('custom-margins', custom);
    return layout.map((item) => {
        const { x, y, width } = item.position;
        const { wide: unused, ...position } = item.position;
        const next = { ...item, position: { ...position, ...(wide && { wide: true }) } };
        if (position.zone || position.overlap || position.lockMove || position.lockSize)
            return place(next, {});
        return place(next, {
            x: measure(before.left - after.left, after.width) + (x * before.width) / after.width,
            width: (width * before.width) / after.width,
        });
    });
}

// 배치를 시작할 때만 DOM을 측정한다. 드래그 중에는 숫자로만 정렬하며 Alt로 잠시 해제한다.
export function alignmentTargets(grid, node, group, box) {
    const page = grid.getBoundingClientRect();
    const x = marks(0, page.width),
        y = [0];
    for (const sibling of grid.querySelectorAll('[data-region]')) {
        if (sibling === node || group?.some((r) => r.id === sibling.dataset.region)) continue;
        const box = sibling.getBoundingClientRect();
        x.push(...marks(box.left - page.left, box.width));
        y.push(...marks(box.top - page.top, box.height));
    }
    if (box) {
        x.push(...marks(box.left, box.width));
        y.push(box.top);
        if (Number.isFinite(box.bottom)) y.push(box.top + box.bottom);
        return { x: x.map((n) => n - box.left), y: y.map((n) => n - box.top) };
    }
    return { x, y };
}

// 반대편은 고정되므로 잡은 변은 포인터만큼, 중심은 절반만큼 움직인다.
function resizeSnap(origin, length, reverse, delta, targets) {
    const edge = origin + (reverse ? 0 : length);
    const direct = snapAxis([edge], targets, delta, 3, -Infinity, Infinity);
    if (direct.guide != null) return { shift: direct.guide - edge, guide: direct.guide };
    const center = origin + length / 2;
    const { guide } = snapAxis([center], targets, delta / 2, 1.5, -Infinity, Infinity);
    if (guide != null) return { shift: 2 * (guide - center), guide };
}

// 비율 고정이나 최소 크기 제한으로 닿을 수 없는 곳에는 정렬선을 그리지 않는다.
function visibleGuide(snap, origin, length) {
    if (snap && marks(origin, length).some((point) => Math.abs(point - snap.guide) < 0.75))
        return snap.guide;
}

function alignResize(start, dx, dy) {
    const { item, targets, height, edge = 'se' } = start;
    const { x, y, width } = item.position;
    const unit = start.pageWidth / regionScale;
    const sx = /[ew]/.test(edge)
        ? resizeSnap(x * unit, width * unit, edge.includes('w'), dx, targets.x)
        : null;
    const sy = /[ns]/.test(edge) ? resizeSnap(y, height, edge.includes('n'), dy, targets.y) : null;
    const next = resizeFree(start, sx?.shift ?? dx, sy?.shift ?? dy);
    const w = next.position.width * unit;
    const h = next.ratio ? (w * next.ratio[1]) / next.ratio[0] : next.height;
    return {
        item: next,
        x: visibleGuide(sx, next.position.x * unit, w),
        y: visibleGuide(sy, next.position.y, h),
    };
}

export function alignRegion(start, dx, dy, skip) {
    if (skip || !start.targets || start.item.position.guides === false)
        return { item: dragFree(start, dx, dy) };
    if (start.resize) return alignResize(start, dx, dy);
    const { x, y, width } = start.item.position;
    const unit = start.pageWidth / regionScale;
    const left = x * unit;
    const sx =
        width === regionScale
            ? { shift: dx }
            : snapAxis(
                  marks(left, width * unit),
                  start.targets.x,
                  dx,
                  3,
                  -left,
                  start.pageWidth - left - width * unit,
              );
    const sy = snapAxis(
        marks(y, start.height),
        start.targets.y,
        dy,
        3,
        (start.box?.minY ?? 0) - y,
        (start.box ? lastTop(start.box, start.height) : maxRegionTop) - y,
    );
    return { item: dragFree(start, sx.shift, sy.shift), x: sx.guide, y: sy.guide };
}
