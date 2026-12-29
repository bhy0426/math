import { homeLayout, banner } from './home-sections.mjs';
import { validateMargins, validateRegionLayout } from './region-layout.mjs';
import { validateCanvasBoxes } from './page-canvas.mjs';

export const librarySlug = 'editor-library';
// 기존 보관함 키는 메인 배치와 모든 화면에서 쓰던 프레임을 계속 가리킨다.
export const defaultArchive = { slug: librarySlug, schema: homeLayout };
export const libraryTitle = '편집 보관함';
export const emptyLibrary = { layouts: [], frames: [] };
export const libraryLimits = { layouts: 10, frames: 20 };

function requireFields(item, first, second) {
    if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item) ||
        Object.keys(item).length !== 2 ||
        !Object.hasOwn(item, first) ||
        !Object.hasOwn(item, second)
    )
        throw new Error('보관함의 설정 항목을 확인하세요.');
}

function validateEntries(entries, limit, field, validate) {
    if (!Array.isArray(entries) || entries.length > limit)
        throw new Error('목록에 최대 ' + limit + '개까지 보관할 수 있습니다.');
    const names = new Set();
    return Array.from(entries, (item) => {
        const frame = field === 'boxes';
        const full = frame && item && Object.hasOwn(item, 'banner');
        const blank = frame && item?.draft === true;
        const spacing = field === 'layout' && item && Object.hasOwn(item, 'margins');
        if (full || blank) {
            const { banner: stored, draft, ...entry } = item;
            requireFields(entry, 'name', 'boxes');
            if (
                (full && (draft !== undefined || !stored?.boxes)) ||
                (!full && (!Array.isArray(entry.boxes) || entry.boxes.length !== 0))
            )
                throw new Error('저장할 프레임을 확인하세요.');
        } else if (spacing) {
            const { margins, ...entry } = item;
            requireFields(entry, 'name', field);
        } else requireFields(item, 'name', field);
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        if (!name || name.length > 30 || /[<>\p{Cc}\u2028\u2029]/u.test(name))
            throw new Error('이름은 한 줄로 1~30자까지 입력하세요.');
        if (names.has(name)) throw new Error('같은 목록에 이미 사용 중인 이름입니다.');
        names.add(name);
        return {
            name,
            [field]: blank ? [] : validate(item[field]),
            ...(blank && { draft: true }),
            ...(full && { banner: banner(item.banner) }),
            ...(spacing && { margins: validateMargins(item.margins) }),
        };
    });
}

export function validateLibrary(value, schema = defaultArchive.schema) {
    requireFields(value, 'layouts', 'frames');
    const library = {
        layouts: validateEntries(value.layouts, libraryLimits.layouts, 'layout', (layout) =>
            validateRegionLayout(layout, schema),
        ),
        frames: validateEntries(value.frames, libraryLimits.frames, 'boxes', validateCanvasBoxes),
    };
    // 본문을 문자열로 한 번 더 감싸므로 실제 PUT 요청의 UTF-8 크기로 검사한다.
    const request = {
        title: libraryTitle,
        status: 'private',
        revision: Number.MAX_SAFE_INTEGER,
        content: JSON.stringify(library),
    };
    if (new TextEncoder().encode(JSON.stringify(request)).length > 1024 * 1024)
        throw new Error('보관함 저장 요청이 1MB를 넘습니다. 사용하지 않는 항목을 삭제하세요.');
    return library;
}
