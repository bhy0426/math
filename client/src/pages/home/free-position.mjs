import { regionScale, minFreeWidth, maxRegionTop } from '../../../../shared/home-sections.mjs';
import { regionSize } from './regions.mjs';

const clamp = (n, min, max) => Math.round(Math.max(min, Math.min(max, n)));
const measure = (pixels, pageWidth) => (pixels / pageWidth) * regionScale;
export const percent = (value) => (value * 100) / regionScale;

// 가로는 본문 폭의 비율, 세로는 글과 목록의 높이에 맞춰 px 단위로 저장한다.
export function place(item, patch) {
    const { x, y, width } = { ...item.position, ...patch };
    const w = clamp(width, minFreeWidth, regionScale);
    return {
        ...item,
        position: {
            x: clamp(x, 0, regionScale - w),
            y: clamp(y, 0, maxRegionTop),
            width: w,
        },
    };
}

export function dragFree(start, dx, dy) {
    const { item, pageWidth, resize, height } = start;
    const { x, y, width } = item.position;
    const shift = measure(dx, pageWidth);
    if (!resize) return place(item, { x: x + shift, y: y + dy });
    const next = place(item, { width: Math.min(regionScale - x, width + shift) });
    if (Math.abs(dy) >= 4) next.height = regionSize(item.width, height + dy).height;
    return next;
}

// 처음 전환할 때 도구를 제외한 실제 화면을 한 번만 측정한다.
export function captureLayout(grid, layout) {
    grid.classList.add('measuring');
    try {
        const page = grid.getBoundingClientRect();
        return layout.map((item) => {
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

export function newPosition(layout, grid) {
    // 모바일은 한 열로 표시하므로 그 화면 높이를 PC 배치에 반영하지 않는다.
    const bottom = window.matchMedia('(max-width: 980px)').matches
        ? Math.max(...layout.map((item) => item.position.y + Math.max(400, item.height)))
        : grid.getBoundingClientRect().height;
    return { x: 0, y: clamp(bottom + 36, 0, maxRegionTop), width: regionScale };
}

export function regionStyle(item, index) {
    const style = { '--span': item.width, '--height': item.height + 'px' };
    if (!item.position) return style;
    const { x, y, width } = item.position;
    return {
        ...style,
        '--left': percent(x) + '%',
        '--top': y + 'px',
        '--width': percent(width) + '%',
        '--layer': index + 1,
    };
}
