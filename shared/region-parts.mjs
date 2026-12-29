import { validateObjectRules } from './object-rules.mjs';
import { validateObjectDesign } from './object-design.mjs';
import {
    appearanceDefaults,
    validateAppearance,
    validateBoxText,
    validateImageBox,
    validateLink,
    validateTextStyle,
} from './banner-layout.mjs';

export const maxRegionParts = 36;
export const maxPartTextLength = 500;
export const maxPartOffset = 2400;
export const minPartScale = 0.05;
export const maxPartScale = 20;

const fields = new Set([
    'dx',
    'dy',
    'sx',
    'sy',
    'hidden',
    'rules',
    'startHidden',
    'design',
    'link',
    'image',
    'alt',
    'fit',
    'text',
    'font',
    'size',
    'color',
    'bold',
    'italic',
    'underline',
    'align',
    'highlight',
    ...Object.keys(appearanceDefaults),
]);

function isRecord(value) {
    return value && typeof value === 'object' && !Array.isArray(value);
}

function validatePart(part) {
    if (
        !isRecord(part) ||
        !Object.keys(part).length ||
        Object.keys(part).some((key) => !fields.has(key))
    )
        throw new Error('수정할 요소의 설정 항목을 확인하세요.');
    for (const key of ['dx', 'dy']) {
        if (key in part && (!Number.isInteger(part[key]) || Math.abs(part[key]) > maxPartOffset))
            throw new Error('요소의 이동 거리를 확인하세요.');
    }
    for (const key of ['sx', 'sy']) {
        const n = part[key];
        if (key in part && (!Number.isFinite(n) || n < minPartScale || n > maxPartScale))
            throw new Error('요소의 크기 배율을 확인하세요.');
    }
    if ('hidden' in part && typeof part.hidden !== 'boolean')
        throw new Error('요소의 숨김 설정을 확인하세요.');
    if ('text' in part) validateBoxText(part.text, maxPartTextLength);
    if ('link' in part) validateLink(part.link);
    validateAppearance(part);
    validateObjectDesign(part);
    validateTextStyle(part);
    validateImageBox(part, true);
    return { ...part, ...(part.link && { link: { ...part.link } }) };
}

// 이름은 화면에서 지정한 편집 요소를 찾는 키다. 선택자·스타일 원문은 받지 않는다.
export function validateRegionParts(parts) {
    if (!isRecord(parts) || Object.keys(parts).length > maxRegionParts)
        throw new Error(`한 영역에서 수정할 수 있는 요소는 최대 ${maxRegionParts}개입니다.`);
    const checked = {};
    for (const [name, part] of Object.entries(parts)) {
        if (
            !/^[a-z][a-z0-9-]{0,39}$/.test(name) ||
            name === 'prototype' ||
            name in Object.prototype
        )
            throw new Error('수정할 요소의 이름을 확인하세요.');
        checked[name] = validatePart(part);
        validateObjectRules(part, name);
    }
    return checked;
}
