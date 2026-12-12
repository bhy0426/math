import {
    canvasWidth,
    canvasHeight,
    minWidth,
    minHeight,
} from '../../../../shared/banner-layout.mjs';

const axes = {
    x: { length: 'width', limit: canvasWidth },
    y: { length: 'height', limit: canvasHeight },
};
const clamp = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));

function bounds(boxes, axis) {
    const { length } = axes[axis];
    const start = Math.min(...boxes.map((box) => box[axis]));
    const end = Math.max(...boxes.map((box) => box[axis] + box[length]));
    return [start, (start + end) / 2, end];
}

// 하나를 고르면 배너를, 여러 개면 선택한 상자를 감싸는 사각형을 기준으로 맞춘다.
export function alignBoxes(boxes, selected, axis, edge) {
    const { length, limit } = axes[axis];
    const target =
        selected.length === 1
            ? (limit * edge) / 2
            : bounds(
                  selected.map((i) => boxes[i]),
                  axis,
              )[edge];
    return boxes.map((box, i) => {
        if (!selected.includes(i)) return box;
        return { ...box, [axis]: Math.round(target - (box[length] * edge) / 2) };
    });
}

function movement(boxes, selected, axis, step, tolerance) {
    const { limit } = axes[axis];
    const moving = bounds(
        selected.map((i) => boxes[i]),
        axis,
    );
    const targets = [0, limit / 2, limit];
    boxes.forEach((box, i) => {
        if (!selected.includes(i)) targets.push(...bounds([box], axis));
    });
    let shift = clamp(step, -moving[0], limit - moving[2]);
    let guide = null;
    let nearest = tolerance;
    for (const edge of moving) {
        for (const target of targets) {
            const distance = Math.abs(target - edge - step);
            const offset = Math.round(target - edge);
            if (distance >= nearest || moving[0] + offset < 0 || moving[2] + offset > limit)
                continue;
            nearest = distance;
            shift = offset;
            guide = target;
        }
    }
    return { shift, guide };
}

export function moveBoxes(boxes, selected, dx, dy, tolerance = 0) {
    const x = movement(boxes, selected, 'x', dx, tolerance);
    const y = movement(boxes, selected, 'y', dy, tolerance);
    return {
        boxes: boxes.map((box, i) =>
            selected.includes(i) ? { ...box, x: box.x + x.shift, y: box.y + y.shift } : box,
        ),
        guides: { x: x.guide, y: y.guide },
    };
}

export function resizeBox(boxes, index, dx, dy) {
    return boxes.map((box, i) =>
        i === index
            ? {
                  ...box,
                  width: clamp(box.width + dx, minWidth, canvasWidth - box.x),
                  height: clamp(box.height + dy, minHeight, canvasHeight - box.y),
              }
            : box,
    );
}
