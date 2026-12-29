import { validateLink } from './banner-layout.mjs';
import { validatePhoto } from './banner-links.mjs';
import { optionKeys, regionOptions } from './region-options.mjs';
import { validateRegionParts } from './region-parts.mjs';
import { validateListStyle } from './list-style.mjs';
import { validateCanvasBoxes } from './page-canvas.mjs';

export const regionLabelLimit = 30;
export const minSectionWidth = 4;
export const maxSectionHeight = 1200;
export const maxCustomSections = 8;
// 자유 배치에서는 가로 위치와 너비를 화면 폭의 1/10000 단위로, 세로 위치는 px로 저장한다.
export const regionScale = 10000;
export const minFreeWidth = 2500;
export const maxRegionTop = 30000;
export const regionZones = ['main', 'left', 'right', 'header', 'footer'];

const customIds = new Set(Array.from({ length: maxCustomSections }, (_, i) => 'custom-' + (i + 1)));
const regionKeys = {
    ...optionKeys,
    id: '',
    label: undefined,
    width: 12,
    height: 0,
    fixed: false,
    ratio: undefined,
    frame: undefined,
    background: undefined,
    activation: undefined,
    position: undefined,
    canvas: undefined,
    listStyle: undefined,
};
const defaultKeys = { ...regionKeys, hidden: false };
const customKeys = { ...regionKeys, boxes: undefined, source: undefined, data: undefined };
export const maxSideMargin = 400;
function marginPair(value) {
    checkKeys(value, { left: 0, right: 0 });
    const { left, right } = value;
    if (![left, right].every((n) => Number.isInteger(n) && n >= 0 && n <= maxSideMargin))
        throw new Error('좌우 여백은 0~' + maxSideMargin + 'px로 입력하세요.');
    return { left, right };
}

const heightLimits = {
    headerHeight: maxSectionHeight,
    bodyHeight: maxRegionTop,
    footerHeight: maxSectionHeight,
};

// 기존 본문 여백은 그대로 두고, 조절한 부분의 여백과 높이만 저장한다.
export function validateMargins(value) {
    checkKeys(value, { left: 0, right: 0, header: undefined, footer: undefined, ...heightLimits });
    const { left, right } = value;
    const margins =
        Object.hasOwn(value, 'left') || Object.hasOwn(value, 'right')
            ? marginPair({ left, right })
            : {};
    if (Object.hasOwn(value, 'header')) margins.header = marginPair(value.header);
    if (Object.hasOwn(value, 'footer')) margins.footer = marginPair(value.footer);
    for (const [key, max] of Object.entries(heightLimits)) {
        if (!Object.hasOwn(value, key)) continue;
        const height = value[key];
        if (!Number.isInteger(height) || height < 0 || height > max)
            throw new Error(`영역 높이는 0~${max}px로 입력하세요.`);
        margins[key] = height;
    }
    if (!Object.keys(margins).length) throw new Error('변경할 여백 또는 높이를 지정하세요.');
    return margins;
}

export function checkKeys(value, example, label = '메인 영역') {
    if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        Object.keys(value).some((key) => !Object.hasOwn(example, key))
    )
        throw new Error(label + '의 설정 항목을 확인하세요.');
}

export function text(value, max, optional = false) {
    if (typeof value !== 'string' || /[<>\u0000-\u001f]/.test(value))
        throw new Error('문구에는 한 줄의 일반 텍스트만 입력하세요.');
    const trimmed = value.trim();
    if (!optional && !trimmed) throw new Error('필수 문구를 입력하세요.');
    if (trimmed.length > max) throw new Error('문구가 입력 가능한 글자 수를 넘었습니다.');
    return trimmed;
}

// 본문 기본 폭은 25%, 확장 배치·겹침·본문 밖은 7%까지 허용한다.
export function minRegionWidth(position) {
    const outside = regionZones.includes(position?.zone) && position.zone !== 'main';
    return position?.wide === true || position?.overlap === true || outside ? 700 : minFreeWidth;
}

export function minRegionTop(position) {
    return position?.overlap === true ? -maxSectionHeight : 0;
}

const positionFlags = { overlap: false, guides: false, lockMove: false, lockSize: false };

function validatePosition(position) {
    checkKeys(position, {
        x: 0,
        y: 0,
        width: regionScale,
        wide: false,
        zone: 'main',
        ...positionFlags,
    });
    const { x, y, width, wide, ...options } = position;
    if (Object.hasOwn(position, 'wide') && typeof wide !== 'boolean')
        throw new Error('영역의 좌우 여백 사용 설정을 확인하세요.');
    if (Object.hasOwn(options, 'zone') && !regionZones.includes(options.zone))
        throw new Error('영역의 배치 위치를 확인하세요.');
    for (const key of Object.keys(positionFlags)) {
        if (Object.hasOwn(options, key) && typeof options[key] !== 'boolean')
            throw new Error('영역의 겹침·안내선·잠금 설정을 확인하세요.');
    }
    if (![x, y, width].every(Number.isInteger))
        throw new Error('영역의 좌표와 너비는 정수로 입력하세요.');
    const minWidth = minRegionWidth(position);
    if (x < 0 || width < minWidth || x + width > regionScale) {
        const minPercent = (minWidth * 100) / regionScale;
        throw new Error(`영역 너비를 ${minPercent}% 이상으로 설정하고 화면 안에 배치하세요.`);
    }
    const minTop = minRegionTop(position);
    if (y < minTop || y > maxRegionTop)
        throw new Error(`영역의 세로 위치는 ${minTop}~${maxRegionTop}px로 설정하세요.`);
    return { x, y, width, ...(wide && { wide: true }), ...options };
}

// 강좌·공지 목록은 제목만 교체한다. 로그인 폼 등 기능 영역은 원래 내용을 항상 유지한다.
const replaceable = new Set(['shortcuts', 'intro', 'courses', 'boards', 'qna', 'profile']);
export function canReplaceContent(item) {
    return !item?.boxes && replaceable.has(item?.source ?? item?.id);
}

function validateRegionCanvas(item) {
    if (item.canvas?.placement === 'overlay') {
        if ((item.source ?? item.id) === 'banners')
            throw new Error('배너는 기존 배너 편집기를 사용하세요.');
        checkKeys(item.canvas, { placement: '', boxes: [], parts: {} }, '영역 내 상자');
        const { placement, boxes } = item.canvas;
        const parts = Object.hasOwn(item.canvas, 'parts')
            ? validateRegionParts(item.canvas.parts)
            : null;
        const onlyParts =
            parts && Object.keys(parts).length && Array.isArray(boxes) && !boxes.length;
        return {
            placement,
            boxes: onlyParts ? [] : validateCanvasBoxes(boxes),
            ...(parts && { parts }),
        };
    }
    checkKeys(item.canvas, { placement: '', boxes: [] }, '영역 내 상자');
    const { placement, boxes } = item.canvas;
    if (placement === 'replace') {
        if (!canReplaceContent(item)) throw new Error('이 영역의 기본 내용은 교체할 수 없습니다.');
    } else if (!['above', 'below', 'left', 'right'].includes(placement)) {
        throw new Error('영역 안의 상자 배치 위치를 확인하세요.');
    }
    return { placement, boxes: validateCanvasBoxes(boxes) };
}

function regionContent(item, { requiredIds, copyData, validateBase, label = '영역' }) {
    if (requiredIds.includes(item?.id)) {
        checkKeys(item, defaultKeys, label);
        if (Object.hasOwn(item, 'hidden') && typeof item.hidden !== 'boolean')
            throw new Error('기본 영역의 숨김 설정을 확인하세요.');
        validateBase?.(item);
        return item.hidden ? { hidden: true } : {};
    }
    if (!customIds.has(item?.id)) throw new Error(`등록되지 않은 ${label}입니다.`);
    checkKeys(item, customKeys, label);
    if (Object.hasOwn(item, 'source')) {
        if (!copyData || !requiredIds.includes(item.source) || Object.hasOwn(item, 'boxes'))
            throw new Error('복사본에는 원본인 기본 영역만 지정하세요.');
        if (!Object.hasOwn(item, 'data')) return { source: item.source };
        return { source: item.source, data: copyData(item.source, item.data) };
    }
    if (Object.hasOwn(item, 'data') || Object.hasOwn(item, 'canvas'))
        throw new Error('자유 영역에는 상자만 추가할 수 있습니다.');
    return { boxes: validateCanvasBoxes(item.boxes) };
}

export function validRegionRatio(ratio) {
    if (!Array.isArray(ratio) || ratio.length !== 2) return false;
    for (const side of ratio) {
        if (!Number.isInteger(side) || side < 1 || side > 10000) return false;
    }
    const value = ratio[0] / ratio[1];
    return value >= 1 / 4 && value <= 16;
}

// 기존 height는 최소 높이다. 비율 잠금과 직접 지정한 고정 높이는 동시에 쓸 수 없다.
function regionHeight(item) {
    const { height, fixed, ratio } = item;
    if (!Number.isInteger(height) || height < 0 || height > maxSectionHeight)
        throw new Error(`높이는 0~${maxSectionHeight}px로 설정하세요.`);
    if (Object.hasOwn(item, 'fixed') && typeof fixed !== 'boolean')
        throw new Error('영역 높이 고정 설정을 확인하세요.');
    if (Object.hasOwn(item, 'ratio')) {
        if (fixed || !validRegionRatio(ratio))
            throw new Error('고정 높이를 해제하고 가로세로 비율을 1:4~16:1로 설정하세요.');
        return { height, ratio: [...ratio] };
    }
    if (fixed && height === 0) throw new Error('고정 높이는 1px 이상으로 설정하세요.');
    return fixed ? { height, fixed: true } : { height };
}

function validateBackground(value) {
    checkKeys(value, { color: '', image: '', fit: '', x: 0, y: 0 }, '영역 배경');
    const { color, image, fit } = value;
    if (
        color !== undefined &&
        color !== 'transparent' &&
        (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))
    )
        throw new Error('배경색을 확인하세요.');
    if (image != null) validatePhoto(image);
    if (fit !== undefined && (!image || !['cover', 'contain'].includes(fit)))
        throw new Error('배경 사진 맞춤을 확인하세요.');
    for (const key of ['x', 'y']) {
        const n = value[key];
        if (n !== undefined && (!image || !Number.isInteger(n) || n < 0 || n > 100))
            throw new Error('배경 사진 위치를 확인하세요.');
    }
    if (color === undefined && image === undefined) throw new Error('배경 설정이 비어 있습니다.');
    return { ...value };
}

function validateRegion(item, schema) {
    const content = regionContent(item, schema);
    const { id, width, frame } = item;
    if (!Number.isInteger(width) || width < minSectionWidth || width > 12)
        throw new Error(`영역 너비는 ${minSectionWidth}~12칸으로 설정하세요.`);
    const region = { id, width, ...regionHeight(item) };
    if (Object.hasOwn(item, 'activation')) {
        validateLink(item.activation);
        const source = item.source ?? id;
        if (
            item.activation?.action &&
            !(
                Array.isArray(item.boxes ?? item.canvas?.boxes) &&
                (item.boxes ?? item.canvas.boxes).some((b) => b?.slides?.length)
            ) &&
            !(source === 'banners' || (schema.slug === 'teacher-layout' && source === 'profile'))
        )
            throw new Error('이 영역에는 넘길 사진이 없습니다.');
        if (item.activation) region.activation = { ...item.activation };
    }
    if (Object.hasOwn(item, 'background')) region.background = validateBackground(item.background);
    if (Object.hasOwn(item, 'canvas')) region.canvas = validateRegionCanvas(item);
    if (Object.hasOwn(item, 'listStyle')) region.listStyle = validateListStyle(item, schema.slug);
    if (Object.hasOwn(item, 'label')) region.label = text(item.label, regionLabelLimit);
    if (Object.hasOwn(item, 'position')) region.position = validatePosition(item.position);
    if (Object.hasOwn(item, 'frame')) {
        if (!['line', 'paper', 'accent'].includes(frame))
            throw new Error('사용할 수 없는 영역 프레임입니다.');
        region.frame = frame;
    }
    return { ...region, ...content, ...regionOptions(item) };
}

// 필수 영역 이름과 사본 내용 검사는 해당 페이지가 정한다. 좌표와 배치 순서는 공통이다.
export function validateRegionLayout(layout, schema) {
    if (!Array.isArray(layout) || layout.length > schema.requiredIds.length + maxCustomSections)
        throw new Error(
            `자유 영역과 복사본은 합쳐서 최대 ${maxCustomSections}개까지 추가할 수 있습니다.`,
        );
    const regions = Array.from(layout, (item) => validateRegion(item, schema));
    const ids = new Set(regions.map((area) => area.id));
    if (ids.size !== regions.length || schema.requiredIds.some((id) => !ids.has(id)))
        throw new Error(`중복되거나 누락된 ${schema.label ?? '영역'}을 확인하세요.`);
    schema.checkCopies?.(regions);
    const positioned = regions.filter((area) => area.position).length;
    if (positioned > 0 && positioned !== regions.length)
        throw new Error('모든 영역에 같은 배치 방식을 사용하세요.');
    const wide = regions[0]?.position?.wide;
    if (regions.some((area) => area.position?.wide !== wide))
        throw new Error('모든 영역에 같은 좌우 여백 설정을 사용하세요.');
    // 자유 배치에서 겹치는 영역은 배열의 뒤쪽이 위에 오므로 저장 순서를 보존한다.
    return regions;
}
