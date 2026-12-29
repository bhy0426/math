// 새 상자와 기존 화면에 같은 서식 규칙을 적용한다. 설정하지 않은 속성은 원래 디자인을 따른다.
export const number = (low, high) => (v) => Number.isInteger(v) && v >= low && v <= high;
export const choice =
    (...allowed) =>
    (v) =>
        allowed.includes(v);
export const color = (v) => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v);
export const background = (v) => v === 'transparent' || color(v);
const corners = number(0, 80);
const shadow = choice('none', 'soft', 'raised', 'deep');
const opacity = number(0, 100);
const time = number(0, 2000);
const state = {
    card: background,
    bg: background,
    color,
    borderColor: color,
    radius: corners,
    shadow,
    opacity,
    zoom: number(75, 135),
};
const rules = {
    card: background,
    radius: corners,
    shadow,
    opacity,
    transition: time,
    tracking: number(-5, 20),
    leading: number(80, 300),
    line: choice('none', 'straight', 'curve', 'dashed', 'dot'),
    lineColor: color,
    lineWidth: number(0, 12),
    lineAngle: number(-20, 20),
    lineOffset: number(-6, 16),
    focusX: opacity,
    focusY: opacity,
    crop: number(100, 220),
    fade: opacity,
    edge: choice('left', 'right', 'top', 'bottom'),
    motion: choice('none', 'fade', 'rise', 'zoom', 'reveal'),
    duration: number(100, 3000),
    hover: (value) => check(value, state),
    active: (value) => check(value, state),
};
export function check(value, fields) {
    return (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        Object.keys(value).length > 0 &&
        Object.entries(value).every(([k, v]) => Object.hasOwn(fields, k) && fields[k](v))
    );
}
export function validateObjectDesign(box) {
    if (Object.hasOwn(box, 'design') && !check(box.design, rules))
        throw new Error('객체의 서식 또는 동작 설정을 확인하세요.');
}
