import { textBox } from '../canvas-editor/presets.mjs';
import { canvasWidth, canvasHeight } from '../../../../shared/banner-layout.mjs';

// 템플릿은 완성 이미지가 아니라 기존 캔버스가 읽는 독립된 상자들로 구성한다.
export const ink = '#16233d',
    white = '#ffffff',
    blue = '#174acb',
    green = '#006751';
export const to = (path) => ({ link: { to: path, newTab: false } });
export const center = { align: 'center' };
export const regular = { bold: false };
export function type(text, x, y, w, h, size, color = ink, style = {}) {
    return { ...textBox(text, x, y, w, h, size, color), ...style };
}
export function label(text, x, y, w, h, bg, color = white, size = 26, path) {
    return type(text, x, y, w, h, size, color, { ...center, highlight: bg, ...(path && to(path)) });
}
export function picture(image, alt, x, y, width, height, fit = 'contain') {
    return { kind: 'image', image, alt, x, y, width, height, fit };
}
export function panel(color, x = 0, y = 0, width = canvasWidth, height = canvasHeight) {
    return picture('solid:' + color, width === canvasWidth ? '배경' : '색면', x, y, width, height);
}
export function template(category, name, reference, ...boxes) {
    // 출처는 선택 창에서만 보여 준다. 저장되는 상자에는 외부 주소를 넣지 않는다.
    return { category, name, reference, boxes };
}

// 참고작은 원장이 링크를 눌러 확인한다. 공개 페이지에서는 링크나 사진을 불러오지 않는다.
export const miri = (title, path, note) => ({
    title: '미리캔버스 · ' + title,
    url:
        'https://file.miricanvas.com/template_json_thumb/2026/' +
        path +
        '/json_thumb.webp?size=800',
    note,
});
