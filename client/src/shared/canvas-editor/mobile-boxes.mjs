import { canvasWidth, canvasHeight } from '../../../../shared/banner-layout.mjs';

// 작은 화면의 짧은 글과 버튼에만 이웃 객체 앞까지 여백을 빌려 준다. 저장된 좌표는 그대로 둔다.
export function mobileBoxes(boxes, scale) {
    return boxes.map((b) => {
        if (b.kind === 'image' || b.part || b.rotation || b.text.includes('\n')) return b;
        const button = b.kind === 'button' || b.link?.to || b.link?.action;
        const size = (b.mobileSize ?? (button ? 14 : 12)) / scale;
        if (size <= b.size) return b;
        const { x, y } = b;
        const right = x + b.width,
            bottom = y + b.height;
        let end = canvasWidth,
            below = canvasHeight;
        for (const other of boxes) {
            if (other === b || other.layer) continue;
            const oRight = other.x + other.width,
                oBottom = other.y + other.height;
            if (other.y < bottom && oBottom > y && other.x >= right)
                end = Math.min(end, other.x - 6);
            if (other.x < right && oRight > x && other.y >= bottom)
                below = Math.min(below, other.y - 3);
        }
        const smallCaption =
            b.size * scale < 10 &&
            b.align === 'left' &&
            b.highlight === 'transparent' &&
            x < canvasWidth / 3;
        const width = button
            ? Math.max(
                  b.width,
                  Math.min(
                      end - x,
                      b.width + 46 / scale,
                      Math.ceil(size * Array.from(b.text).length + 26),
                  ),
              )
            : smallCaption
              ? Math.max(b.width, Math.min(end, canvasWidth * 0.6) - x)
              : b.width;
        const height = Math.max(b.height, Math.min(below - y, Math.ceil(size * 1.06)));
        return { ...b, width, height };
    });
}
