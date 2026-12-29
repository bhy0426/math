import { popupSize } from '../../../../shared/page-popups.mjs';

export const footerHeight = 38;
const gap = 10;
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

// 사진과 상자에 같은 배율을 적용하고 닫기 버튼의 크기는 유지한다.
export function popupRect(popup, viewport) {
    const spaceX = viewport.width - 2 * gap;
    const spaceY = viewport.height - 2 * gap - footerHeight;
    const scale = Math.min(1, spaceX / popup.width, spaceY / popup.height);
    // 세로로 긴 전단도 하단의 두 버튼을 누를 공간은 남긴다.
    const width = Math.max(Math.min(spaceX, 160), Math.round(popup.width * scale));
    const height = Math.max(1, Math.round(popup.height * scale));
    return {
        left: gap + Math.round(((spaceX - width) * popup.x) / 10000),
        top: gap + Math.round(((spaceY - height) * popup.y) / 10000),
        width,
        height,
    };
}

function adjust(start, size, delta, near, far, limit, min, max) {
    const end = start + size;
    if (near) start = clamp(start + delta, Math.max(gap, end - max), end - min);
    else if (!far) start = clamp(start + delta, gap, limit - size);
    const length = near
        ? end - start
        : far
          ? clamp(size + delta, min, Math.min(max, limit - start))
          : size;
    const remaining = limit - gap - length;
    return {
        length,
        position: remaining > 0 ? Math.round(((start - gap) * 10000) / remaining) : 5000,
    };
}

export function dragPopup(rect, viewport, edge, dx, dy) {
    const x = adjust(
        rect.left,
        rect.width,
        !edge || /[ew]/.test(edge) ? Math.round(dx) : 0,
        edge.includes('w'),
        edge.includes('e'),
        viewport.width - gap,
        popupSize.minWidth,
        popupSize.maxWidth,
    );
    const y = adjust(
        rect.top,
        rect.height,
        !edge || /[ns]/.test(edge) ? Math.round(dy) : 0,
        edge.includes('n'),
        edge.includes('s'),
        viewport.height - gap - footerHeight,
        popupSize.minHeight,
        popupSize.maxHeight,
    );
    return { x: x.position, y: y.position, ...(edge && { width: x.length, height: y.length }) };
}

export function koreanDay(now = Date.now()) {
    return new Date(now + 9 * 3600000).toISOString().slice(0, 10);
}
