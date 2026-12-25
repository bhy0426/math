import {
    boxBounds,
    canvasWidth,
    canvasHeight,
    maxBoxes,
} from '../../../../shared/banner-layout.mjs';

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
    teacher: [
        '수업 안내',
        '정다움 선생님의 수학 수업',
        '풀이의 출발점을 찾고\n기출문제로 다시 확인합니다.',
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

// 프레임은 일반 상자 묶음이다. 추가한 뒤에는 각각의 글과 사진을 따로 편집한다.
export const frameWidth = 456;
export const frameHeight = 172;
function label(text, x, y, width, height, size, fill, color = '#ffffff') {
    return { ...textBox(text, x, y, width, height, size, color), align: 'center', highlight: fill };
}

export const frames = {
    '특강 안내': [
        label('고등 수학', 0, 4, 136, 40, 22, '#164eb9'),
        textBox('겨울방학 특강', 0, 52, 456, 68, 54),
        textBox('개념부터 실전 문제까지', 0, 128, 456, 40, 27, '#164eb9'),
    ],
    '수업 시간': [
        label('화 · 목', 0, 16, 144, 140, 34, '#173755'),
        textBox('오후 6시', 166, 18, 290, 75, 50),
        textBox('중등 심화반', 168, 96, 288, 54, 30, '#334f71'),
    ],
    '강조 문구': [
        { ...label('이달의 학습 목표', 0, 10, 456, 72, 36, '#ffdb6a', '#352709'), font: 'serif' },
        label('매일 세 문제씩 풀어 보기', 0, 82, 456, 80, 28, '#fff5cd', '#352709'),
    ],
    준비물: [
        label('준비물', 0, 14, 122, 46, 23, '#00604d'),
        {
            ...label('교재  ·  풀이 노트  ·  필기구', 0, 60, 456, 98, 30, '#ffffff', '#005146'),
            borderStyle: 'solid',
            borderColor: '#00604d',
            borderWidth: 3,
        },
    ],
    '질문과 답변': [
        label('Q', 0, 10, 68, 68, 36, '#6242a8'),
        textBox('복습은 어떻게 하나요?', 84, 10, 372, 68, 32),
        label('A', 0, 94, 68, 68, 36, '#e7e0fa', '#5638a6'),
        { ...textBox('틀린 문제를 다시 풀어 봐요.', 84, 94, 372, 68, 27), bold: false },
    ],
    '한 줄 공지': [label('수업 장소가 변경됩니다', 0, 42, 456, 88, 34, '#982f45')],
    '교재 소개': [
        {
            kind: 'image',
            image: 'textbooks',
            alt: '수학 교재',
            x: 0,
            y: 0,
            width: 176,
            height: 172,
        },
        textBox('수업 교재', 198, 16, 258, 54, 26, '#0356ad'),
        textBox('공통수학 1', 198, 70, 258, 80, 44),
    ],
    '사진과 설명': [
        {
            kind: 'image',
            image: 'questions',
            alt: '질문 노트',
            x: 0,
            y: 0,
            width: 456,
            height: 120,
        },
        label('수업 현장', 0, 120, 456, 52, 26, '#1d3959'),
    ],
};

// 여섯 후보 중 기존 상자(회전 포함)에 가장 덜 겹치는 곳에 묶음으로 놓는다.
export function placeFrame(name, boxes, photo) {
    const items = frames[name];
    if (boxes.length + items.length > maxBoxes) return [];
    const occupied = boxes.map(boxBounds);
    const right = canvasWidth - frameWidth;
    const bottom = canvasHeight - frameHeight;
    function overlap(x, y) {
        return occupied.reduce((area, box) => {
            const width = Math.min(x + frameWidth, box.x + box.width) - Math.max(x, box.x);
            const height = Math.min(y + frameHeight, box.y + box.height) - Math.max(y, box.y);
            return area + Math.max(0, width) * Math.max(0, height);
        }, 0);
    }
    const slots = [24, bottom - 24].flatMap((y) =>
        [24, right - 24, Math.round(right / 2)].map((x) => ({ x, y, area: overlap(x, y) })),
    );
    const spot = slots.sort((a, b) => a.area - b.area)[0];
    return items.map((box) => ({
        ...box,
        ...(box.kind === 'image' ? photo : null),
        x: box.x + spot.x,
        y: box.y + spot.y,
    }));
}
