import { regionScale, maxRegionTop, minRegionWidth } from '../../../../shared/home-sections.mjs';

// 바깥 내비게이션과 사이트 정보는 그대로 두고 편집 캔버스 안에 가로 띠를 만든다.
const uses = (layout, zone) => layout.some((r) => !r.hidden && r.position?.zone === zone);
export function bandHeight(layout, margins, zone) {
    const height = margins?.[zone + 'Height'];
    return uses(layout, zone) ? Math.max(48, height ?? 160) : (height ?? 0);
}
export const sideMin = (layout, zone) => (uses(layout, zone) ? 96 : 0);

export function measurePage(grid, layout, margins) {
    const rect = grid.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const normal =
        grid.classList.contains('wide-grid') && margins?.left == null
            ? grid.closest('.site-main').getBoundingClientRect()
            : rect;
    return {
        width,
        origin: rect.left,
        span: rect.width,
        left: Math.max(sideMin(layout, 'left'), normal.left),
        right: Math.max(sideMin(layout, 'right'), width - normal.right),
        header: bandHeight(layout, margins, 'header'),
        footer: bandHeight(layout, margins, 'footer'),
        body: Math.max(
            0,
            Math.round(rect.height - parseFloat(getComputedStyle(grid).paddingBottom)),
        ),
    };
}

// x와 너비는 소속 구역의 비율이다. 겹침을 켜면 페이지 전체 폭을 기준으로 바꾼다.
// 구역 정보가 없는 옛 배치는 저장 당시 격자를 사용한다.
export const legacyFree = (pos) => !!pos?.wide && !pos.zone && pos.overlap !== false;

export function zoneBox(page, pos) {
    const { width, origin, span, left, right, header, footer, body } = page;
    const box = { left: 0, top: 0, width: span, minY: 0, bottom: footer ? body : Infinity };
    if (legacyFree(pos))
        return { ...box, minY: -header, bottom: footer ? body + footer : Infinity };
    if (pos.overlap)
        return {
            ...box,
            left: -origin,
            width,
            minY: -header,
            bottom: footer ? body + footer : Infinity,
        };
    if (!pos.zone) return box;
    if (pos.zone === 'header' || pos.zone === 'footer') {
        const head = pos.zone === 'header';
        return {
            ...box,
            left: -origin,
            width,
            top: head ? -header : body,
            bottom: head ? header : footer,
        };
    }
    if (pos.zone === 'left') return { ...box, left: -origin, width: left };
    if (pos.zone === 'right') return { ...box, left: width - origin - right, width: right };
    return { ...box, left: left - origin, width: width - left - right };
}

export function bandItem(pos) {
    return !pos?.overlap && (pos?.zone === 'header' || pos?.zone === 'footer');
}

export function lastTop(box, height) {
    return Math.max(box.minY, Math.min(maxRegionTop, Math.floor(box.bottom - height)));
}

export function withinBox(position, box, height) {
    return Math.max(box.minY, Math.min(position.y, lastTop(box, height)));
}

// 오른쪽 클릭 지점과 기존 좌표 모두 같은 기준으로 바꾼다.
export function localPoint(page, pos, point) {
    const box = zoneBox(page, pos);
    return {
        x: Math.round((point.x * page.span - regionScale * box.left) / box.width),
        y: Math.round(point.y - box.top),
    };
}

export function updatePlacement(item, next, page, height) {
    const from = item.position,
        pos = next.position;
    if (!from || !pos || (from.zone === pos.zone && from.overlap === pos.overlap)) return next;
    const before = zoneBox(page, from);
    const after = zoneBox(
        {
            ...page,
            header: page.header || (pos.zone === 'header' ? 160 : 0),
            footer: page.footer || (pos.zone === 'footer' ? 160 : 0),
            left: pos.zone === 'left' ? Math.max(96, page.left) : page.left,
            right: pos.zone === 'right' ? Math.max(96, page.right) : page.right,
        },
        pos,
    );
    const unit = regionScale / after.width;
    const width = Math.max(
        minRegionWidth(pos),
        Math.min(regionScale, Math.round((from.width * before.width) / after.width)),
    );
    const x = Math.round((before.left + (from.x * before.width) / regionScale - after.left) * unit);
    const y =
        from.zone !== pos.zone && (bandItem(pos) || bandItem(from))
            ? 0
            : before.top + from.y - after.top;
    return {
        ...next,
        position: {
            ...pos,
            x: Math.max(0, Math.min(x, regionScale - width)),
            width,
            y: withinBox({ y }, after, height),
        },
    };
}

// 다른 폭의 구역을 같이 움직여도 픽셀 간격은 유지한다.
export function movementLimits(grid, page, group) {
    return group.map(({ id, position: p, height }) => {
        const box = zoneBox(page, p);
        const unit = box.width / regionScale;
        const h =
            grid.querySelector('[data-region="' + id + '"] .region-body')?.offsetHeight ?? height;
        return {
            id,
            unit,
            left: -p.x * unit,
            right: (regionScale - p.width - p.x) * unit,
            up: Math.min(0, box.minY - p.y),
            down: Math.max(0, lastTop(box, h) - p.y),
        };
    });
}
export function commonShift(limits, dx, dy) {
    for (const v of limits) {
        dx = Math.min(v.right, Math.max(v.left, dx));
        dy = Math.min(v.down, Math.max(v.up, dy));
    }
    return Object.fromEntries(
        limits.map(({ id, unit }) => [id, { x: Math.round(dx / unit), y: Math.round(dy) }]),
    );
}
