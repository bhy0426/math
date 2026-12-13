// 영역과 글·사진 상자가 같은 기준으로 양 끝과 중심에 맞도록 한다.
export function marks(start, length) {
    return [start, start + length / 2, start + length];
}

export function snapAxis(moving, targets, step, tolerance, min, max) {
    let shift = Math.max(min, Math.min(max, Math.round(step)));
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
