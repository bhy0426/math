// 같은 body라도 강좌 목록과 강의 목록은 서로 다른 항목을 표시한다.
const course = {
    columns: true,
    fields: { cover: '교재 표지', teacher: '강사', description: '소개' },
};
const table = { fields: { number: '번호' } };
const lists = {
    'home-sections/courses': course,
    'home-sections/boards': { columns: true, fields: { pin: '고정 표시' } },
    'courses-layout/body': {
        columns: true,
        fields: { ...course.fields, number: '번호', link: '강좌 보기 문구' },
    },
    'course-detail-layout/body': {
        columns: true,
        fields: {
            cover: '썸네일',
            number: '강의 순서',
            description: '설명',
            link: '강의 보기 문구',
        },
    },
    'boards-layout/list': { fields: { ...table.fields, pin: '고정 표시' } },
    'qna-layout/questions': table,
    'teacher-layout/curriculum': { fields: { number: '번호', topic: '주제' } },
};

export function listOptions(item, slug = 'home-sections') {
    return lists[slug + '/' + (item.source ?? item.id)];
}

export const listDesigns = { card: '카드', line: '구분선', soft: '채움' };
export const listSizes = {
    gap: ['항목 간격', 0, 36, 12],
    padding: ['안쪽 여백', 0, 32, 14],
    radius: ['모서리', 0, 24, 4],
    size: ['제목 크기', 13, 28, 17],
};
export const listColors = {
    title: ['제목', '#203955'],
    background: ['배경', '#ffffff'],
    border: ['테두리', '#c7d3e0'],
    hover: ['마우스를 올릴 때', '#e4f0ff'],
};

// 학생별 조회값은 저장하지 않는다. 숨길 수 있는 항목과 서식 값만 허용한다.
export function validateListStyle(item, slug) {
    const options = listOptions(item, slug);
    const style = item.listStyle;
    if (
        !options ||
        !style ||
        typeof style !== 'object' ||
        Array.isArray(style) ||
        !Object.keys(style).length
    )
        throw new Error('목록 서식을 적용할 영역과 항목을 확인하세요.');
    for (const [key, value] of Object.entries(style)) {
        if (key === 'design' && typeof value === 'string' && Object.hasOwn(listDesigns, value))
            continue;
        if (key === 'columns' && options.columns && [1, 2, 3].includes(value)) continue;
        if (Object.hasOwn(listSizes, key)) {
            const [, min, max] = listSizes[key];
            if (Number.isInteger(value) && value >= min && value <= max) continue;
        }
        if (
            Object.hasOwn(listColors, key) &&
            typeof value === 'string' &&
            /^#[0-9a-f]{6}$/i.test(value)
        )
            continue;
        if (
            key === 'hidden' &&
            Array.isArray(value) &&
            value.length &&
            value.length === new Set(value).size &&
            value.every((name) => typeof name === 'string' && Object.hasOwn(options.fields, name))
        )
            continue;
        throw new Error('목록 서식의 값이나 표시 항목을 확인하세요.');
    }
    return { ...style, ...(style.hidden && { hidden: [...style.hidden] }) };
}
