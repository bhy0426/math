import { validateBoxList } from './banner-layout.mjs';

export const canvasBlockName = 'mathsite/canvas';

export function validateCanvasBoxes(boxes) {
    return validateBoxList(boxes);
}

// 미리보기와 공개 화면은 같은 상자 목록을 읽는다. HTML과 CSS를 입력받지 않는다.
export function canvasPayload(boxes) {
    return encodeURIComponent(JSON.stringify(validateCanvasBoxes(boxes)));
}

export function canvasMarkup(boxes) {
    return `<div data-mathsite-canvas="${canvasPayload(boxes)}"></div>`;
}
