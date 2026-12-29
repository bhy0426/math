import { marks, snapAxis } from '../alignment.mjs';
import {
    canvasWidth,
    canvasHeight,
    minWidth,
    minHeight,
    maxWidth,
    maxHeight,
    positionLimits,
    boxBounds,
} from '../../../../shared/banner-layout.mjs';

const axes = {
    x: { length: 'width', limit: canvasWidth },
    y: { length: 'height', limit: canvasHeight },
};
const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));

// 두 축을 차례로 제한해 회전 모서리의 일부라도 영역에 남도록 한다.
function contain(box) {
    const { left, right } = positionLimits(box);
    const x = clamp(box.x, left, right);
    const { top, bottom } = positionLimits({ ...box, x });
    return { ...box, x, y: clamp(box.y, top, bottom) };
}

export function rotateBox(box, rotation) {
    return contain({ ...box, rotation });
}

// 마우스 이동량을 상자의 두 축으로 변환하고 반대편 꼭짓점을 고정한다.
function resize(box, dx, dy, corner) {
    const angle = ((box.rotation || 0) * Math.PI) / 180;
    const c = Math.cos(angle),
        s = Math.sin(angle);
    const side = corner.includes('w') ? -1 : 1;
    const end = corner.includes('n') ? -1 : 1;
    const width = clamp(box.width + side * (c * dx + s * dy), minWidth, maxWidth);
    const height = clamp(box.height + end * (c * dy - s * dx), minHeight, maxHeight);
    const dw = (width - box.width) / 2,
        dh = (height - box.height) / 2;
    return contain({
        ...box,
        width,
        height,
        x: box.x + c * side * dw - s * end * dh - dw,
        y: box.y + s * side * dw + c * end * dh - dh,
    });
}

export function resizeBox(boxes, index, dx, dy, corner = 'se') {
    return boxes.map((box, i) => (i === index ? resize(box, dx, dy, corner) : box));
}

export function updateBox(box, patch) {
    return contain({ ...box, ...patch });
}

function bounds(boxes, axis) {
    const { length } = axes[axis];
    const start = Math.min(...boxes.map((box) => box[axis]));
    const end = Math.max(...boxes.map((box) => box[axis] + box[length]));
    return marks(start, end - start);
}

// 하나는 작업 영역을 기준으로, 여러 개는 선택한 상자들의 바깥선을 기준으로 정렬한다.
export function alignBoxes(boxes, selected, axis, edge) {
    const frames = boxes.map(boxBounds);
    const target =
        selected.length === 1
            ? (axes[axis].limit * edge) / 2
            : bounds(
                  selected.map((i) => frames[i]),
                  axis,
              )[edge];
    return boxes.map((box, i) => {
        if (!selected.includes(i)) return box;
        const offset = target - bounds([frames[i]], axis)[edge];
        return contain({ ...box, [axis]: box[axis] + offset });
    });
}

function movement(boxes, frames, selected, axis, step, tolerance) {
    const { limit } = axes[axis];
    const moving = bounds(
        selected.map((i) => frames[i]),
        axis,
    );
    const targets = [0, limit / 2, limit];
    frames.forEach((frame, i) => {
        if (!selected.includes(i)) targets.push(...bounds([frame], axis));
    });
    // 여러 상자는 같은 거리만 이동해 선택 묶음의 간격을 보존한다.
    const [start, end] = axis === 'x' ? ['left', 'right'] : ['top', 'bottom'];
    let min = -Infinity,
        max = Infinity;
    for (const i of selected) {
        const box = boxes[i],
            limits = positionLimits(box);
        min = Math.max(min, limits[start] - box[axis]);
        max = Math.min(max, limits[end] - box[axis]);
    }
    return snapAxis(moving, targets, step, tolerance, min, max);
}

export function moveBoxes(boxes, selected, dx, dy, tolerance = 0) {
    const frames = boxes.map(boxBounds);
    const x = movement(boxes, frames, selected, 'x', dx, tolerance);
    const next = boxes.map((box, i) =>
        selected.includes(i) ? { ...box, x: box.x + x.shift } : box,
    );
    const y = movement(next, frames, selected, 'y', dy, tolerance);
    return {
        boxes: next.map((box, i) => (selected.includes(i) ? { ...box, y: box.y + y.shift } : box)),
        guides: { x: x.guide, y: y.guide },
    };
}

// 잘린 모서리의 손잡이는 작업 영역 가장자리에 남겨 다시 줄일 수 있게 한다.
export function resizeHandle(box, corner, scale, stageHeight = canvasHeight) {
    const angle = ((box.rotation || 0) * Math.PI) / 180;
    const c = Math.cos(angle),
        s = Math.sin(angle);
    const radius = 7 / scale;
    const cx = box.x + box.width / 2,
        cy = box.y + box.height / 2;
    // 축소 화면에서도 네 손잡이가 상자 가운데를 덮지 않게 한다.
    const u = (corner.includes('w') ? -1 : 1) * Math.max(box.width / 2, 12 / scale);
    const v = (corner.includes('n') ? -1 : 1) * Math.max(box.height / 2, 12 / scale);
    const x = clamp(cx + c * u - s * v, radius, canvasWidth - radius) - cx;
    const y = clamp(cy + s * u + c * v, radius, stageHeight - radius) - cy;
    return { dx: c * x + s * y, dy: c * y - s * x };
}

// 위쪽 손잡이가 잘릴 때는 반대편으로 옮긴다. 상자가 화면을 채우면 안쪽에 둔다.
export function rotationHandle(box, scale, stageHeight = canvasHeight) {
    const angle = ((box.rotation || 0) * Math.PI) / 180;
    const sin = Math.sin(angle),
        cos = Math.cos(angle);
    const cx = box.x + box.width / 2,
        cy = box.y + box.height / 2;
    const offset = box.height / 2 + 22 / scale;
    const radius = 12 / scale;
    const safe = (n, limit) => Math.max(radius, Math.min(limit - radius, n));
    for (const distance of [offset, -offset]) {
        const x = cx + sin * distance,
            y = cy - cos * distance;
        if (x === safe(x, canvasWidth) && y === safe(y, stageHeight)) {
            return { dx: 0, dy: -distance, flip: distance < 0 };
        }
    }
    const x = safe(cx + sin * offset, canvasWidth) - cx;
    const y = safe(cy - cos * offset, stageHeight) - cy;
    return { dx: x * cos + y * sin, dy: y * cos - x * sin, flip: false };
}
