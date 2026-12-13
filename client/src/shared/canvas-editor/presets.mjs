import { canvasWidth, canvasHeight } from '../../../../shared/banner-layout.mjs';

export function textBox(text, x, y, width, height, size, color = '#0b1e35') {
    return {
        kind: 'text',
        text,
        x,
        y,
        width,
        height,
        size,
        color,
        font: 'sans',
        bold: true,
        italic: false,
        underline: false,
        align: 'left',
        highlight: 'transparent',
    };
}

// 페이지별 예시는 원장이 선택할 때만 일반 상자로 들어간다. 별도의 틀 정보는 저장하지 않는다.
const examples = {
    home: ['학습 안내', '오늘의 수학 공부', '강좌에서 수업을 듣고\n궁금한 점은 Q&A에 남겨 주세요.'],
    info: [
        '학원 소개',
        '풀이 과정을 함께 봅니다',
        '어디서 막혔는지 질문해 주세요.\n풀이를 보며 같이 짚어 볼게요.',
    ],
    courses: [
        '수강 안내',
        '강좌를 선택해 주세요',
        '강좌 이름을 누르면\n시청할 수 있는 강의가 열립니다.',
    ],
    boards: [
        '학원 소식',
        '수업 전 확인해 주세요',
        '수업 일정과 준비물은\n아래 공지에서 확인할 수 있어요.',
    ],
    login: [
        '로그인 안내',
        '수업을 이어 가세요',
        '가입한 계정으로 로그인하고\n수강할 강좌를 선택해 주세요.',
    ],
    register: [
        '회원가입 안내',
        '첫 수업을 준비해요',
        '가입 신청 후 학원에서 승인하면\n강좌를 이용할 수 있습니다.',
    ],
};

export const layouts = { right: '사진 오른쪽', left: '사진 왼쪽', wide: '사진 위에 글' };

export function pageBoxes(slug, layout) {
    const [label, title, body] = examples[slug];
    const wide = layout === 'wide';
    const left = layout === 'left';
    const note = ['info', 'boards', 'register'].includes(slug);
    const x = left ? 620 : 58;
    const width = wide ? 455 : 520;
    return [
        {
            kind: 'image',
            image: note ? 'questions' : 'textbooks',
            alt: note ? '질문 메모가 놓인 수학 노트' : '공통수학 교재와 도형 자',
            x: wide ? 0 : left ? 20 : 630,
            y: wide ? 0 : 18,
            width: wide ? canvasWidth : 530,
            height: wide ? canvasHeight : 385,
        },
        textBox(label, x, 66, width, 42, 24, note ? '#00654f' : '#0054b2'),
        textBox(title, x, 124, width, 90, 48),
        { ...textBox(body, x, 230, width, 108, 29, '#32465a'), bold: false },
    ];
}
