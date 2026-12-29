import { validateObjectRules } from './object-rules.mjs';
import { validateObjectDesign } from './object-design.mjs';
import { bannerDestination, teacherLink, validatePhoto } from './banner-links.mjs';

// 편집기와 서버 모두 원본 배너 픽셀을 기준으로 위치와 크기를 계산한다.
export const canvasWidth = 1180;
export const canvasHeight = 421;
// 조절 손잡이로 영역을 넘길 수 있지만 아주 큰 렌더링 면적은 허용하지 않는다.
export const maxWidth = canvasWidth * 2;
export const maxHeight = canvasHeight * 2;
export const maxBoxes = 16;
export const minWidth = 32;
export const minHeight = 16;
export const minSize = 12;
export const maxSize = 96;
export const maxTextLength = 180;
export const maxButtonLength = 14;
export const maxAltLength = 80;
export const maxBorderWidth = 6;
export const appearanceDefaults = {
    rotation: 0,
    borderStyle: 'none',
    borderWidth: 2,
    borderColor: '#163966',
    fillOpacity: 100,
};

const positionFields = ['kind', 'x', 'y', 'width', 'height'];
const imageFields = [...positionFields, 'image', 'alt'];
const textFields = [
    ...positionFields,
    'text',
    'font',
    'size',
    'bold',
    'italic',
    'underline',
    'align',
    'color',
    'highlight',
];
const imageKeys = new Set([
    ...imageFields,
    'layer',
    'slides',
    'rotation',
    'link',
    'fit',
    'design',
    'touchSize',
    'objectId',
    'rules',
    'startHidden',
]);
const textKeys = new Set([
    ...textFields,
    'mobileSize',
    ...Object.keys(appearanceDefaults),
    'link',
    'design',
    'touchSize',
    'objectId',
    'rules',
    'startHidden',
]);

function isColor(value) {
    return typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value);
}

// 직각 회전에서 0에 가까운 계산 오차로 인해 경계에 맞춘 상자가 거절되지 않게 한다.
function axisLength(value) {
    return Math.abs(value) < 1e-9 ? 0 : Math.abs(value);
}

// CSS와 같은 상자 중심을 기준으로 회전한 뒤 화면상의 가로·세로 범위를 구한다.
export function boxBounds({ x, y, width, height, rotation = appearanceDefaults.rotation }) {
    const radians = (rotation * Math.PI) / 180;
    const cos = axisLength(Math.cos(radians));
    const sin = axisLength(Math.sin(radians));
    const outerWidth = width * cos + height * sin;
    const outerHeight = height * cos + width * sin;
    return {
        x: x + (width - outerWidth) / 2,
        y: y + (height - outerHeight) / 2,
        width: outerWidth,
        height: outerHeight,
    };
}

export function fitsCanvas(box) {
    const { x, y, width, height } = boxBounds(box);
    return x >= 0 && y >= 0 && x + width <= canvasWidth && y + height <= canvasHeight;
}

// 작업 영역과 상자가 양쪽의 가로·세로 축에서 모두 겹쳐야 한다.
// 8px 안쪽에서 검사해 완전히 사라지거나 가장자리에 1px만 남는 상자를 막는다.
const inset = 8;
export function positionLimits({ x, y, width, height, rotation = 0 }) {
    const angle = (rotation * Math.PI) / 180;
    const cos = Math.cos(angle),
        sin = Math.sin(angle);
    const frame = boxBounds({ x, y, width, height, rotation });
    const area = boxBounds({
        x: 0,
        y: 0,
        width: canvasWidth - 2 * inset,
        height: canvasHeight - 2 * inset,
        rotation,
    });
    const cx = (canvasWidth - width) / 2,
        cy = (canvasHeight - height) / 2;
    const reachX = (canvasWidth + frame.width) / 2 - inset;
    const reachY = (canvasHeight + frame.height) / 2 - inset;
    const dx = Math.max(-reachX, Math.min(reachX, x - cx));
    const dy = Math.max(-reachY, Math.min(reachY, y - cy));
    const horizontal = (width + area.width) / 2;
    const vertical = (height + area.height) / 2;

    // 회전한 양 축에 각 중심 간 거리를 투영해 허용 구간을 좁힌다.
    function range(center, reach, offset, c, s, along, across) {
        let min = -reach,
            max = reach;
        for (const [factor, shift, extent] of [
            [c, s * offset, along],
            [-s, c * offset, across],
        ]) {
            if (Math.abs(factor) < 1e-9) continue;
            const middle = -shift / factor;
            const radius = extent / Math.abs(factor);
            min = Math.max(min, middle - radius);
            max = Math.min(max, middle + radius);
        }
        return [Math.ceil(center + min - 1e-8), Math.floor(center + max + 1e-8)];
    }
    const [left, right] = range(cx, reachX, dy, cos, sin, horizontal, vertical);
    const [top, bottom] = range(cy, reachY, dx, cos, -sin, vertical, horizontal);
    return { left, right, top, bottom };
}

function visibleBox(box) {
    if (fitsCanvas(box)) return true;
    const { left, right, top, bottom } = positionLimits(box);
    return box.x >= left && box.x <= right && box.y >= top && box.y <= bottom;
}

export function validateAppearance(box) {
    // 기존 저장본은 선택 속성을 채워 넣지 않고 검사할 때만 기본값을 사용한다.
    const { rotation, borderStyle, borderWidth, borderColor, fillOpacity } = {
        ...appearanceDefaults,
        ...box,
    };
    if (!Number.isInteger(rotation) || Math.abs(rotation) > 360)
        throw new Error('회전 각도는 -360~360도의 정수로 입력하세요.');
    if (
        !['none', 'solid', 'dashed', 'dotted'].includes(borderStyle) ||
        !Number.isInteger(borderWidth) ||
        borderWidth < 1 ||
        borderWidth > maxBorderWidth ||
        !isColor(borderColor)
    )
        throw new Error('상자의 테두리 종류, 두께, 색상을 확인하세요.');
    if (!Number.isInteger(fillOpacity) || fillOpacity < 0 || fillOpacity > 100)
        throw new Error('채우기 불투명도는 0~100의 정수로 입력하세요.');
}

export function validateLink(link) {
    // link 생략은 배너 링크 상속, null은 해당 상자에서만 이동 안 함.
    if (link === null) return;
    if (
        link &&
        typeof link === 'object' &&
        !Array.isArray(link) &&
        Object.keys(link).length === 1 &&
        Object.hasOwn(link, 'action') &&
        ['previous', 'next', 'group-previous', 'group-next'].includes(link.action)
    )
        return;
    if (
        !link ||
        typeof link !== 'object' ||
        Array.isArray(link) ||
        Object.keys(link).length !== 2 ||
        !Object.hasOwn(link, 'to') ||
        typeof link.newTab !== 'boolean'
    )
        throw new Error('상자의 이동 주소와 새 탭 설정을 확인하세요.');
    bannerDestination(link.to, link.newTab);
}

// 템플릿에 넣을 수 있는 로컬 그림과 단색 면만 허용한다. 외부 주소나 SVG 원문은 받지 않는다.
export const shortcutImages = {
    '/info': 'shortcut-school',
    [teacherLink.to]: 'shortcut-teacher',
    '/courses': 'shortcut-play',
    '/info/qna': 'shortcut-question',
    '/boards': 'shortcut-news',
};

const presetImages = new Set([
    'textbooks',
    'cover-book',
    'cover-note',
    'ding-book',
    'ding-note',
    'questions',
    'abacus',
    'angles',
    'archway',
    'areas',
    'awards',
    'bell',
    'books',
    'brackets',
    'bubble',
    'calendarcard',
    'chalk',
    'clips',
    'coach',
    'compass',
    'confetti',
    'dayring',
    'instructor',
    'learnblocks',
    'learncircle',
    'learnfraction',
    'learnpythagoras',
    'lecturer',
    'letters',
    'mentor',
    'mesh',
    'mic',
    'notepad',
    'orbit',
    'parabola',
    'postmark',
    'professor',
    'ridge',
    'safety',
    ...Object.values(shortcutImages),
    'slate',
    'slope',
    'solids',
    'speaker',
    'speech',
    'stationery',
    'steps',
    'tangram',
    'target',
    'triangle',
    'tutor',
    'watch',
    'winter',
]);

export function panelColor(image) {
    return typeof image === 'string' && /^solid:#[a-f0-9]{6}$/i.test(image) ? image.slice(6) : null;
}

export function isBannerAsset(image) {
    return (
        ['ding-book', 'ding-note', 'cover-book', 'cover-note'].includes(image) ||
        !!panelColor(image)
    );
}
export function isPresetImage(image) {
    return presetImages.has(image) || !!panelColor(image);
}

// 표시 방식을 저장하지 않은 예전 사진은 기존 프레임과 같은 방식으로 표시한다.
export function imageFit({ image, fit }) {
    return fit ?? (isPresetImage(image) ? 'cover' : 'contain');
}

// 상자에는 필수 항목이 있고 기존 화면의 요소에는 수정한 항목만 있다.
export function validateImageBox(box, allowPreset) {
    const { image, alt, fit } = box;
    if (Object.hasOwn(box, 'image') && (!allowPreset || !isPresetImage(image)))
        validatePhoto(image);
    if (fit !== undefined && fit !== 'contain' && fit !== 'cover')
        throw new Error('사진 표시 방식은 전체 보기 또는 채우기를 선택하세요.');
    if (!Object.hasOwn(box, 'alt')) return;
    if (
        typeof alt !== 'string' ||
        !alt.trim() ||
        alt.length > maxAltLength ||
        /[<>\p{Cc}\u2028\u2029]/u.test(alt)
    )
        throw new Error('사진 설명은 1~80자의 한 줄 문구로 입력하세요.');
}

export function validateBoxText(text, limit = maxTextLength) {
    if (
        typeof text !== 'string' ||
        !text.trim() ||
        text.length > limit ||
        /[<>\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(text)
    )
        throw new Error('글 상자의 문구와 길이를 확인하세요.');
}

function validateTextBox(box, button) {
    const { kind, text } = box;
    if (kind === 'button' && button === undefined)
        throw new Error('자유 배치 영역에는 글과 사진만 넣을 수 있습니다.');
    if (kind !== 'text' && kind !== 'button')
        throw new Error('글·사진·버튼 상자만 사용할 수 있습니다.');
    validateBoxText(text);
    if (
        kind === 'button' &&
        (text !== button || text.length > maxButtonLength || /[\r\n\u2028\u2029]/.test(text))
    )
        throw new Error('버튼 상자에는 기존 버튼과 같은 한 줄 문구를 입력하세요.');
    validateTextStyle(box);
}

export function validateTextStyle(box) {
    if (
        box.mobileSize !== undefined &&
        (!Number.isInteger(box.mobileSize) || box.mobileSize < 10 || box.mobileSize > 40)
    )
        throw new Error('모바일 글자 크기는 10~40px입니다.');
    const { size } = box;
    if (
        ('font' in box && !['sans', 'serif', 'mono'].includes(box.font)) ||
        ('size' in box && (!Number.isInteger(size) || size < minSize || size > maxSize)) ||
        ['bold', 'italic', 'underline'].some(
            (key) => key in box && typeof box[key] !== 'boolean',
        ) ||
        ('align' in box && !['left', 'center', 'right'].includes(box.align)) ||
        ('color' in box && !isColor(box.color)) ||
        ('highlight' in box && box.highlight !== 'transparent' && !isColor(box.highlight))
    )
        throw new Error('상자의 글꼴, 정렬, 색상 설정을 확인하세요.');
}

function validateBox(box, button) {
    const isImage = box?.kind === 'image';
    const required = isImage ? imageFields : textFields;
    const allowed = isImage ? imageKeys : textKeys;
    if (
        !box ||
        typeof box !== 'object' ||
        Array.isArray(box) ||
        Object.keys(box).some((key) => !allowed.has(key)) ||
        !required.every((key) => Object.hasOwn(box, key))
    )
        throw new Error('상자 설정 항목을 확인하세요.');

    const { x, y, width, height } = box;
    validateObjectRules(box);
    if (
        box.touchSize !== undefined &&
        (!Number.isInteger(box.touchSize) || box.touchSize < 44 || box.touchSize > 64)
    )
        throw new Error('모바일 터치 높이는 44~64px입니다.');
    validateAppearance(box);
    validateObjectDesign(box);
    if (
        ![x, y, width, height].every(Number.isInteger) ||
        width < minWidth ||
        width > maxWidth ||
        height < minHeight ||
        height > maxHeight ||
        !visibleBox(box)
    )
        throw new Error('상자 크기는 작업 영역의 두 배까지이며, 일부가 영역 안에 보여야 합니다.');
    if (Object.hasOwn(box, 'link')) validateLink(box.link);
    if (isImage) {
        if (box.layer !== undefined && box.layer !== 'background')
            throw new Error('배경 객체 설정을 확인하세요.');
        validateImageBox(box, button === undefined || !!box.layer || isBannerAsset(box.image));
        if (box.slides !== undefined) {
            if (
                !Array.isArray(box.slides) ||
                !box.slides.length ||
                box.slides.length > 11 ||
                panelColor(box.image)
            )
                throw new Error('사진 묶음은 2~12장이어야 합니다.');
            for (const slide of box.slides) {
                if (
                    !slide ||
                    Object.keys(slide).length !== 2 ||
                    !Object.hasOwn(slide, 'image') ||
                    !Object.hasOwn(slide, 'alt') ||
                    panelColor(slide.image)
                )
                    throw new Error('추가 사진 설정을 확인하세요.');
                validateImageBox(slide, true);
            }
        }
    } else validateTextBox(box, button);
    return { ...box };
}

// 배너와 본문 편집기가 상자의 위치·서식·링크 규칙을 공유한다.
export function validateBoxList(boxes, button) {
    if (!Array.isArray(boxes) || boxes.length < 1 || boxes.length > maxBoxes)
        throw new Error(`상자는 1~${maxBoxes}개까지 사용할 수 있습니다.`);
    const checked = Array.from(boxes, (box) => validateBox(box, button));
    const required = checked.find((b) => b.kind === 'button');
    if (
        required &&
        (required.startHidden ||
            (required.objectId &&
                checked.some((b) => b.rules?.some((r) => r.target === required.objectId))))
    )
        throw new Error('필수 버튼은 숨길 수 없습니다.');
    const ids = checked.map((b) => b.objectId).filter(Boolean);
    if (new Set(ids).size !== ids.length) throw new Error('중복된 객체 식별자입니다.');
    return checked;
}

export function validateBoxes(boxes, button) {
    const checked = validateBoxList(boxes, button);
    if (checked.filter((box) => box.kind === 'button').length !== 1)
        throw new Error('배너마다 기존 버튼 한 개를 유지하세요.');
    return checked;
}
