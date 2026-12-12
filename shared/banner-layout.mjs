// 편집기와 서버 모두 원본 배너 픽셀을 기준으로 위치와 크기를 계산한다.
export const canvasWidth = 1180;
export const canvasHeight = 421;
export const maxBoxes = 16;
export const minWidth = 32;
export const minHeight = 16;
export const minSize = 12;
export const maxSize = 96;
export const maxTextLength = 180;
export const maxButtonLength = 14;

const fields = [
    'kind',
    'text',
    'x',
    'y',
    'width',
    'height',
    'font',
    'size',
    'bold',
    'italic',
    'underline',
    'align',
    'color',
    'highlight',
];

function isColor(value) {
    return typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value);
}

function validateBox(box, button) {
    if (
        !box ||
        typeof box !== 'object' ||
        Array.isArray(box) ||
        Object.keys(box).length !== fields.length ||
        !fields.every((key) => Object.hasOwn(box, key))
    )
        throw new Error('상자 설정 항목을 확인하세요.');

    const { kind, text, x, y, width, height, size } = box;
    if (kind !== 'text' && kind !== 'button')
        throw new Error('글과 버튼 상자만 사용할 수 있습니다.');
    if (
        typeof text !== 'string' ||
        !text.trim() ||
        text.length > maxTextLength ||
        /[<>\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(text)
    )
        throw new Error('글 상자의 문구와 길이를 확인하세요.');
    if (
        kind === 'button' &&
        (text !== button || text.length > maxButtonLength || /[\r\n\u2028\u2029]/.test(text))
    )
        throw new Error('버튼 상자에는 기존 버튼과 같은 한 줄 문구를 입력하세요.');

    if (
        ![x, y, width, height].every(Number.isInteger) ||
        x < 0 ||
        y < 0 ||
        width < minWidth ||
        height < minHeight ||
        x + width > canvasWidth ||
        y + height > canvasHeight
    )
        throw new Error('상자의 크기와 배너 안의 위치를 확인하세요.');
    if (
        !['sans', 'serif', 'mono'].includes(box.font) ||
        !Number.isInteger(size) ||
        size < minSize ||
        size > maxSize ||
        ![box.bold, box.italic, box.underline].every((value) => typeof value === 'boolean') ||
        !['left', 'center', 'right'].includes(box.align) ||
        !isColor(box.color) ||
        (box.highlight !== 'transparent' && !isColor(box.highlight))
    )
        throw new Error('상자의 글꼴, 정렬, 색상 설정을 확인하세요.');
    return { ...box };
}

export function validateBoxes(boxes, button) {
    if (!Array.isArray(boxes) || boxes.length < 1 || boxes.length > maxBoxes)
        throw new Error('배너의 상자 개수를 확인하세요.');
    const checked = Array.from(boxes, (box) => validateBox(box, button));
    if (checked.filter((box) => box.kind === 'button').length !== 1)
        throw new Error('배너마다 기존 버튼 한 개를 유지하세요.');
    return checked;
}
