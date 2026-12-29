import { validateBoxList } from './banner-layout.mjs';
import { checkKeys, text } from './region-layout.mjs';

export const popupLimit = 8;
export const popupSize = { minWidth: 180, maxWidth: 1440, minHeight: 100, maxHeight: 1200 };

// x와 y는 팝업을 뺀 화면 여백에서의 상대 위치다. 0은 왼쪽·위, 10000은 오른쪽·아래다.
export function validatePopups(items) {
    if (!Array.isArray(items) || items.length > popupLimit)
        throw new Error('팝업창은 페이지마다 최대 ' + popupLimit + '개입니다.');
    const seen = new Set();
    const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
    return items.map((item) => {
        checkKeys(
            item,
            { id: 0, name: 0, enabled: 0, x: 0, y: 0, width: 0, height: 0, color: 0, boxes: 0 },
            '팝업창',
        );
        const { id, name, enabled, x, y, width, height, color, boxes } = item;
        if (typeof id !== 'string' || !/^[a-z0-9-]{1,50}$/.test(id) || seen.has(id))
            throw new Error('팝업창 식별자가 잘못되었거나 중복됩니다.');
        seen.add(id);
        if (
            typeof enabled !== 'boolean' ||
            typeof color !== 'string' ||
            !/^#[a-f0-9]{6}$/i.test(color)
        )
            throw new Error('팝업창의 표시 설정과 배경색을 확인하세요.');
        if (
            !inRange(x, 0, 10000) ||
            !inRange(y, 0, 10000) ||
            !inRange(width, popupSize.minWidth, popupSize.maxWidth) ||
            !inRange(height, popupSize.minHeight, popupSize.maxHeight)
        )
            throw new Error('팝업창 위치와 크기를 확인하세요.');
        return {
            id,
            name: text(name, 40),
            enabled,
            x,
            y,
            width,
            height,
            color,
            boxes: validateBoxList(boxes),
        };
    });
}

export function popupFields(doc) {
    return Object.hasOwn(doc, 'popups') ? { popups: validatePopups(doc.popups) } : {};
}
