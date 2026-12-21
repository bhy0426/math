import { type, panel, label, picture, regular, center, white, ink } from './parts.mjs';

// 소식·행사·상담에 쓰는 공통 조판. 모든 요소는 같은 캔버스의 개별 상자로 만든다.
export const cobalt = '#1541b7',
    pine = '#00614d',
    red = '#bf3031',
    gold = '#ffdd57',
    navy = '#112342',
    milk = '#fff9eb',
    plum = '#65279d';
const captions = {
    abacus: '주판',
    coach: '수학 코치',
    instructor: '선생님',
    learnblocks: '쌓기나무',
    learncircle: '부채꼴과 원',
    learnfraction: '분수 모형',
    lecturer: '수업 중인 선생님',
    professor: '강연자',
    slope: '직선의 기울기',
    triangle: '삼각형',
    winter: '겨울 풍경',
    bell: '울리는 종',
    speaker: '소식을 전하는 확성기',
    speech: '겹쳐진 대화 풍선',
    awards: '월계수와 별',
    postmark: '우표와 편지 봉투',
    watch: '아날로그 시계',
    calendarcard: '탁상 달력',
    archway: '무대 커튼',
    mic: '강연용 마이크',
    bubble: '답변 말풍선',
    ridge: '산 너머 달',
    chalk: '초록 칠판',
    mesh: '모눈종이',
    confetti: '축하 색종이',
    compass: '컴퍼스',
    tutor: '강사',
    mentor: '수학 선생님',
    tangram: '칠교새',
    safety: '주의 띠',
    brackets: '모서리 장식',
    stationery: '필기구',
    orbit: '궤적',
    solids: '입체 모형',
    books: '참고서',
    parabola: '이차함수 그래프',
    steps: '계단',
    notepad: '메모지',
    clips: '종이테이프',
    dayring: '원 표시',
    questions: '질문하는 모습',
    textbooks: '교재 사진',
};
export const art = (id, x = 0, y = 0, w = 1180, h = 421) => picture(id, captions[id], x, y, w, h);
export const line = (s, y, size, color = ink, style = {}) =>
    type(s, 48, y, 1084, Math.ceil(size * 1.36), size, color, { ...center, ...style });
export const ribbon = (s, y, bg, fg = white, h = 62) =>
    label(s, 0, y, 1180, h, bg, fg, Math.min(33, Math.floor(h * 0.54)));
export const badge = (s, y, w, bg, fg = white) =>
    label(s, Math.round(590 - w / 2), y, w, 49, bg, fg, 26);
export const serif = { font: 'serif' };
export const note = (s, x, y, w, fg = ink, size = 29) =>
    type(s, x, y, w, Math.ceil(size * 1.5), size, fg, regular);
export function head(kicker, title, fg = ink, accent = fg, x = 58, y = 47, w = 570, size = 65) {
    return [
        type(kicker, x, y, w, 48, 28, accent),
        type(
            title,
            x,
            y + 55,
            w,
            title.includes('\n') ? Math.ceil(size * 2.48) : Math.ceil(size * 1.35),
            size,
            fg,
        ),
    ];
}
export function tags(items, y, bg, fg = white, x = 60, w = 1060, h = 78) {
    const step = Math.floor(w / items.length);
    return items.map((s, i) =>
        label(
            s,
            x + step * i,
            y,
            step - 12,
            h,
            bg,
            fg,
            s.includes('\n') ? 25 : Math.min(36, Math.floor((step - 35) / s.length)),
        ),
    );
}
export function rows(items, x, y, w, dy, bg, fg = ink, tab = 147) {
    return items.flatMap(([key, value], i) => [
        label(key, x, y + i * dy, tab, dy - 13, bg, white, 25),
        type(value, x + tab + 17, y + i * dy, w - tab - 17, dy - 13, 28, fg),
    ]);
}
export function agenda(items, x, y, w, dy, fg = ink, accent = cobalt) {
    return items.flatMap((s, i) => [
        type('0' + (i + 1), x, y + dy * i, 60, dy, 30, accent, { font: 'mono' }),
        type(s, x + 70, y + dy * i, w - 70, dy, 31, fg),
    ]);
}
export function columns(
    items,
    y,
    accent,
    fg = ink,
    background = white,
    x = 55,
    width = 1070,
    h = 145,
) {
    const step = Math.floor(width / items.length);
    return items.flatMap(([a, b], i) => {
        const l = x + step * i;
        return [
            panel(background, l, y, step - 13, h),
            type(a, l + 7, y + 10, step - 27, 47, 26, accent, center),
            type(b, l + 7, y + 54, step - 27, h - 65, 32, fg, center),
        ];
    });
}
export function paper(color = ink, x = 36, y = 28, w = 1108, h = 365) {
    return [panel(color, x, y, w, h), panel(white, x + 6, y + 6, w - 12, h - 12)];
}
export function message(s, x, y, w, bg, fg = white, size = 33) {
    return type(s, x, y, w, 73, size, fg, { ...center, highlight: bg });
}
