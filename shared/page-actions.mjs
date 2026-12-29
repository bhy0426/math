import { check, color, number } from './object-design.mjs';

export const actionSlots = {
    top: '제목 위',
    toolbar: '관리 메뉴',
    content: '목록 위',
    bottom: '목록 아래',
};

function exactFields(value, keys) {
    return (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        Object.keys(value).length === keys.length &&
        keys.every((key) => Object.hasOwn(value, key))
    );
}

const appearance = { color, bg: color, borderColor: color, radius: number(0, 80) };
const state = (value) => check(value, appearance);

// 등록 동작은 각 화면이 맡는다. 문서로는 허용된 버튼의 표시·위치·서식만 바꾼다.
function action(slug, title, id, label) {
    function validate(doc) {
        if (!exactFields(doc, ['button'])) throw new Error('등록 버튼 설정을 확인하세요.');
        if (doc.button === null) return { button: null };
        const { design, ...button } = doc.button ?? {};
        if (!exactFields(button, ['id', 'slot', 'x']) || button.id !== id)
            throw new Error('이 페이지에서 사용할 수 없는 버튼입니다.');
        if (design !== undefined && !check(design, { ...appearance, hover: state, active: state }))
            throw new Error('관리 버튼의 서식을 확인하세요.');
        const { slot, x } = button;
        if (typeof slot !== 'string' || !Object.hasOwn(actionSlots, slot))
            throw new Error('버튼을 놓을 영역을 선택하세요.');
        if (!Number.isInteger(x) || x < 0 || x > 100)
            throw new Error('가로 위치는 0부터 100 사이의 정수로 입력하세요.');
        return { button: { id, slot, x, ...(design && { design }) } };
    }
    const initial = { button: { id, slot: 'toolbar', x: 100 } };
    return { slug, title, id, label, slots: actionSlots, initial, validate };
}

export const pageActions = {
    courses: action('courses-actions', '강좌 목록 관리 버튼', 'create-course', '강좌 등록'),
    'course-detail': action(
        'course-detail-actions',
        '강좌 상세 관리 버튼',
        'create-lecture',
        '영상 등록',
    ),
    boards: action('boards-actions', '공지사항 관리 버튼', 'create-board', '공지 작성'),
    qna: action('qna-actions', '질문과 답변 관리 버튼', 'create-answer', '답변 등록'),
};
