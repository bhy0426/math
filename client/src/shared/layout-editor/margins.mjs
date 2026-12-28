import { maxSideMargin, minRegionWidth, regionScale } from '../../../../shared/region-layout.mjs';
import { measurePage, zoneBox, sideMin } from './zones.mjs';
import { place } from './free-position.mjs';

// 기존 본문은 최상위 left/right 값이다. 다른 영역을 바꿀 때 저장된 값은 건드리지 않는다.
export function withMargins(margins, target, pair) {
    const next = { ...margins };
    if (target === 'body') {
        delete next.left;
        delete next.right;
        Object.assign(next, pair);
    } else if (pair) next[target] = pair;
    else delete next[target];
    return Object.keys(next).length ? next : null;
}

function limitFor(target, width) {
    // 작은 노트북에서도 로고, 메뉴와 검색창에 필요한 폭을 남긴다.
    const space = target === 'header' ? (width - 900) / 2 : width * 0.35;
    return Math.max(0, Math.min(maxSideMargin, Math.floor(space)));
}

// 메인과 하위 페이지 모두 site-main과 같은 틀의 상단·하단 영역만 조정한다.
export function sitePart(grid, name) {
    return grid.closest('.site-main')?.parentElement.querySelector('.site-' + name);
}

export function applyPageMargins(grid, margins) {
    if (!grid || !margins) return;
    const sidebar = grid.closest('.site-main.has-sidebar');
    const parts = ['header', 'footer'].filter((name) => margins[name]);
    function resize() {
        const width = document.documentElement.clientWidth;
        grid.style.setProperty('--page-width', width + 'px');
        if (sidebar && margins.left != null) {
            const max = limitFor('body', width);
            for (const edge of ['left', 'right'])
                sidebar.style.setProperty('--page-' + edge, Math.min(max, margins[edge]) + 'px');
        }
        for (const name of parts) {
            const max = limitFor(name, width);
            const node = sitePart(grid, name);
            if (!node) continue;
            node.setAttribute('data-custom-insets', '');
            for (const edge of ['left', 'right']) {
                node.style.setProperty(
                    '--inset-' + edge,
                    Math.min(max, margins[name][edge]) + 'px',
                );
            }
        }
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(document.documentElement);
    return () => {
        observer.disconnect();
        grid.style.removeProperty('--page-width');
        sidebar?.style.removeProperty('--page-left');
        sidebar?.style.removeProperty('--page-right');
        for (const name of parts) {
            const node = sitePart(grid, name);
            if (!node) continue;
            node.removeAttribute('data-custom-insets');
            node.style.removeProperty('--inset-left');
            node.style.removeProperty('--inset-right');
        }
    };
}

// 페이지 여백은 화면 기준 px, 선택한 영역은 본문 기준 상대 좌표로 저장한다.
export function rulerBounds(target, grid, margins, item, layout = []) {
    const width = document.documentElement.clientWidth;
    const box = grid.getBoundingClientRect();
    if (target === 'region') {
        const pos = item.position;
        const slot = zoneBox(measurePage(grid, layout, margins), pos);
        const unit = slot.width / regionScale;
        const left = Math.round(unit * pos.x);
        const right = Math.round(unit * (regionScale - pos.x - pos.width));
        const available = Math.floor(slot.width - minRegionWidth(pos) * unit);
        return {
            width,
            origin: box.left + slot.left,
            span: slot.width,
            left,
            right,
            available,
            max: available,
        };
    }
    const pair = target === 'body' ? margins : margins?.[target];
    const body = target === 'body';
    const normal =
        body && !grid.closest('.has-sidebar') && !grid.classList.contains('wide-grid')
            ? box
            : grid.closest('.site-main').getBoundingClientRect();
    const leftMin = body ? sideMin(layout, 'left') : 0;
    const rightMin = body ? sideMin(layout, 'right') : 0;
    const max = limitFor(target, width);
    const left = pair?.left == null ? Math.round(normal.left) : Math.min(pair.left, max);
    const right =
        pair?.right == null ? Math.round(width - normal.right) : Math.min(pair.right, max);
    return {
        width,
        origin: 0,
        span: width,
        left: Math.max(left, leftMin),
        right: Math.max(right, rightMin),
        leftMin,
        rightMin,
        max,
        available: width,
    };
}

export function regionInsets(item, pair, span) {
    const x = Math.round((pair.left / span) * regionScale);
    const right = Math.round((pair.right / span) * regionScale);
    return place(item, { x, width: regionScale - x - right });
}
