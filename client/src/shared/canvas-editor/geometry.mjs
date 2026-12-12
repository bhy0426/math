import {
    canvasWidth,
    canvasHeight,
    minWidth,
    minHeight,
    boxBounds,
} from '../../../../shared/banner-layout.mjs';

const axes = {
    x: { length: 'width', limit: canvasWidth },
    y: { length: 'height', limit: canvasHeight },
};
const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));

// x, y는 회전 전 상자의 위치다. 실제로 보이는 네 모서리가 모두 들어갈 좌표만 허용한다.
export function positionLimits(box) {
    const frame = boxBounds(box);
    const left = Math.ceil((frame.width - box.width) / 2 - 1e-8);
    const top = Math.ceil((frame.height - box.height) / 2 - 1e-8);
    return {
        left,
        top,
        right: canvasWidth - box.width - left,
        bottom: canvasHeight - box.height - top,
    };
}

function contain(box) {
    const { left, top, right, bottom } = positionLimits(box);
    return { ...box, x: clamp(box.x, left, right), y: clamp(box.y, top, bottom) };
}

// 회전한 상자가 작업 영역보다 큰 경우에만 비율을 줄인다. 드래그 도중에는 원래 크기에서 다시 계산한다.
function fitSize(box) {
    let { width, height } = box;
    let limits = positionLimits(box);
    while (limits.left > limits.right || limits.top > limits.bottom) {
        const frame = boxBounds({ ...box, width, height });
        const factor = Math.min((canvasWidth - 1) / frame.width, (canvasHeight - 1) / frame.height);
        width = Math.max(minWidth, Math.floor(width * factor));
        height = Math.max(minHeight, Math.floor(height * factor));
        limits = positionLimits({ ...box, width, height });
    }
    return { width, height };
}

export function rotateBox(box, rotation) {
    const changed = { ...box, rotation };
    const { width, height } = fitSize(changed);
    return contain({
        ...changed,
        width,
        height,
        x: box.x + (box.width - width) / 2,
        y: box.y + (box.height - height) / 2,
    });
}

// 회전된 상자에서 끈 거리를 상자 자체의 가로·세로 방향으로 변환한다.
function resize(box, dx, dy) {
    const angle = ((box.rotation || 0) * Math.PI) / 180;
    const c = Math.cos(angle),
        s = Math.sin(angle);
    const width = clamp(box.width + c * dx + s * dy, minWidth, canvasWidth);
    const height = clamp(box.height - s * dx + c * dy, minHeight, canvasHeight);
    if (!box.rotation)
        return {
            ...box,
            width: Math.min(width, canvasWidth - box.x),
            height: Math.min(height, canvasHeight - box.y),
        };
    const size = fitSize({ ...box, width, height });
    const dw = (size.width - box.width) / 2,
        dh = (size.height - box.height) / 2;
    return contain({
        ...box,
        ...size,
        x: box.x + (c - 1) * dw - s * dh,
        y: box.y + s * dw + (c - 1) * dh,
    });
}

export function resizeBox(boxes, index, dx, dy) {
    return boxes.map((box, i) => (i === index ? resize(box, dx, dy) : box));
}

export function updateBox(box, patch) {
    if ('rotation' in patch) return rotateBox(box, patch.rotation);
    if ('width' in patch || 'height' in patch) {
        const size = fitSize({ ...box, ...patch });
        return contain({ ...box, ...size });
    }
    return contain({ ...box, ...patch });
}

function bounds(boxes, axis) {
    const { length } = axes[axis];
    const start = Math.min(...boxes.map((box) => box[axis]));
    const end = Math.max(...boxes.map((box) => box[axis] + box[length]));
    return [start, (start + end) / 2, end];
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

function movement(frames, selected, axis, step, tolerance) {
    const { limit } = axes[axis];
    const moving = bounds(
        selected.map((i) => frames[i]),
        axis,
    );
    const targets = [0, limit / 2, limit];
    frames.forEach((frame, i) => {
        if (!selected.includes(i)) targets.push(...bounds([frame], axis));
    });
    const min = Math.ceil(-moving[0] - 1e-8),
        max = Math.floor(limit - moving[2] + 1e-8);
    let shift = clamp(step, min, max);
    let guide = null;
    let nearest = tolerance;
    for (const edge of moving) {
        for (const target of targets) {
            const distance = Math.abs(target - edge - step);
            const offset = Math.round(target - edge);
            if (distance >= nearest || offset < min || offset > max) continue;
            nearest = distance;
            shift = offset;
            guide = target;
        }
    }
    return { shift, guide };
}

export function moveBoxes(boxes, selected, dx, dy, tolerance = 0) {
    const frames = boxes.map(boxBounds);
    const x = movement(frames, selected, 'x', dx, tolerance);
    const y = movement(frames, selected, 'y', dy, tolerance);
    return {
        boxes: boxes.map((box, i) =>
            selected.includes(i) ? { ...box, x: box.x + x.shift, y: box.y + y.shift } : box,
        ),
        guides: { x: x.guide, y: y.guide },
    };
}

// 위쪽 손잡이가 잘릴 때는 반대편으로 옮긴다. 상자가 화면을 채우면 안쪽에 둔다.
export function rotationHandle(box, scale) {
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
        if (x === safe(x, canvasWidth) && y === safe(y, canvasHeight)) {
            return { dx: 0, dy: -distance, flip: distance < 0 };
        }
    }
    const x = safe(cx + sin * offset, canvasWidth) - cx;
    const y = safe(cy - cos * offset, canvasHeight) - cy;
    return { dx: x * cos + y * sin, dy: y * cos - x * sin, flip: false };
}
