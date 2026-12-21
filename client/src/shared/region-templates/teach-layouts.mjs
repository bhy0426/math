import { type, panel, picture, label, regular, center, white, ink, to } from './parts.mjs';

// 색면, 기본 글자, 강조색, 강조색 위 글자
const tones = {
    royal: ['#1749d9', white, '#ffdf54', ink],
    sky: ['#e3f4ff', '#173271', '#135ad4', white],
    mint: ['#dcf9eb', '#113f41', '#006b57', white],
    cream: ['#fff5dc', '#402214', '#a23920', white],
    forest: ['#103e37', white, '#d0ed70', ink],
    sea: ['#07646a', white, '#ffde78', ink],
    indigo: ['#27215b', white, '#b5f9e8', ink],
    violet: ['#6736cd', white, '#f8ec7c', ink],
    lilac: ['#eee7ff', '#37186c', '#652bc1', white],
    plum: ['#611c44', white, '#ffcf80', '#4e1832'],
    red: ['#ce302b', white, '#fff3b0', '#6f1716'],
    peach: ['#ffeadf', '#5a211f', '#c53620', white],
    yellow: ['#ffda47', '#242035', '#242035', '#ffdf4a'],
    night: ['#10182c', white, '#fbd16b', ink],
    black: ['#14171d', white, '#c7fc65', ink],
    cobalt: ['#102454', white, '#7af6fc', ink],
    snow: ['#f7fbff', '#102754', '#184db8', white],
    pink: ['#ffe6ec', '#5a2542', '#981852', white],
    white: [white, ink, '#0b7b68', white],
    charcoal: ['#24212d', white, '#ffad68', '#24212d'],
};
const artNames = {
    tutor: '책을 안고 있는 강사',
    mentor: '연필을 든 강사',
    instructor: '기하 담당 강사',
    professor: '사고력 수학 담당 강사',
    coach: '초등 수학 담당 강사',
    lecturer: '미적분 담당 강사',
    books: '수학 교재',
    stationery: '모눈 수첩과 연필',
    solids: '입체도형',
    compass: '제도용 컴퍼스와 삼각자',
    orbit: '입체 곡면',
    parabola: '이차함수 그래프',
    slope: '직선의 기울기',
    steps: '계단',
    triangle: '직각삼각형',
    tangram: '칠교 조각',
    clips: '메모지',
    notepad: '연습장',
    winter: '눈이 내려 쌓인 산',
    target: '과녁과 화살',
    abacus: '알록달록한 주판',
    slate: '수학 교실 칠판',
};
const art = (id, ...box) => picture(id, artNames[id], ...box);
const ribbon = (text, bg, color) => label(text, 0, 353, 1180, 68, bg, color, 26);
const heading = (text, y, size, color) =>
    type(text, 55, y, 1070, Math.ceil(size * 1.38), size, color, center);
const index = (i) => String(i + 1).padStart(2, '0');

// 큰 글자와 삽화로 시작하는 표지. 하나의 문구나 그림은 각각 독립된 상자다.
export function cover(t, id, eyebrow, title, description, band) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        label(eyebrow, 62, 43, 255, 44, accent, reverse, 23),
        type(title, 58, 98, 663, 170, 69, fg),
        type(description, 63, 278, 630, 49, 26, fg, regular),
        art(id, 695, 4, 464, 388),
        ribbon(band, accent, reverse),
    ];
}
export function spread(t, id, tag, title, description, button, path = '/courses') {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        panel(accent, 0, 0, 396, 421),
        art(id, 22, 12, 476, 409),
        type(tag, 532, 54, 564, 41, 25, accent),
        type(title, 527, 104, 620, 99, 65, fg),
        type(description, 532, 206, 594, 88, 26, fg, regular),
        label(button, 532, 316, 229, 57, accent, reverse, 24, path),
    ];
}
export function quote(t, id, tag, title, author, topic) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 60, 29, 694, 47, 24, accent),
        type('“', 47, 77, 74, 110, 90, accent, { font: 'serif' }),
        type(title, 124, 91, 668, 164, 54, fg, { font: 'serif' }),
        type(author, 128, 302, 291, 57, 32, fg),
        label(topic, 434, 307, 248, 48, accent, reverse, 22),
        art(id, 751, 18, 412, 403),
    ];
}
export function headline(t, id, tag, title, focus, copy) {
    const [bg, fg, accent] = tones[t];
    return [
        panel(bg),
        type(tag, 65, 28, 611, 54, 24, fg),
        type(title, 47, 85, 648, 112, 82, fg, { italic: true }),
        type(focus, 86, 199, 612, 116, 81, accent, { italic: true }),
        type(copy, 70, 334, 636, 53, 25, fg, regular),
        art(id, 706, 0, 465, 421),
    ];
}
export function spotlight(t, id, topic, first, second, details) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        label(topic, 385, 20, 410, 47, accent, reverse, 23),
        type(first, 19, 134, 403, 119, 74, fg, { align: 'right' }),
        type(second, 758, 134, 403, 119, 74, accent),
        art(id, 438, 78, 304, 304),
        ribbon(details, fg, bg),
    ];
}
export function margin(t, icons, tag, title, subtitle, action, path = '/courses') {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        art(icons[0], -46, 79, 274, 316),
        art(icons[1], 951, 35, 274, 306),
        label(tag, 436, 44, 308, 43, accent, reverse, 23),
        type(title, 237, 115, 706, 103, 67, fg, center),
        type(subtitle, 246, 228, 688, 62, 28, fg, { ...center, ...regular }),
        label(action, 464, 309, 252, 61, accent, reverse, 25, path),
    ];
}
export function scene(t, tag, title, info, link) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        picture('winter', artNames.winter, 0, 0, 1180, 421, 'cover'),
        heading(tag, 43, 25, accent),
        heading(title, 94, 74, fg),
        heading(info, 210, 28, fg),
        label(link, 465, 284, 250, 57, accent, reverse, 25, '/boards'),
    ];
}
export function banner(t, id, category, title, points, description) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        panel(accent, 0, 0, 1180, 79),
        type(category, 53, 0, 572, 79, 31, reverse),
        type(description, 636, 0, 490, 79, 24, reverse, { align: 'right' }),
        type(title, 49, 104, 706, 103, 64, fg),
        ...points.map((s, i) => type('✓   ' + s, 55, 220 + i * 54, 669, 48, 28, fg, regular)),
        art(id, 695, 84, 448, 337),
    ];
}
export function column(t, id, tag, title, topics) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        panel(accent, 781, 0, 399, 421),
        type(tag, 50, 31, 645, 43, 26, accent),
        type(title, 44, 80, 703, 91, 61, fg),
        art(id, 418, 173, 349, 294),
        ...topics.flatMap(([key, value], i) => [
            type(key, 826, 33 + i * 122, 311, 34, 22, reverse),
            type(value, 826, 69 + i * 122, 326, 64, 35, reverse),
        ]),
        type('강좌 보기  →', 54, 315, 295, 54, 26, fg, to('/courses')),
    ];
}
export function grid(t, id, tag, title, list) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 53, 26, 468, 46, 25, accent),
        type(title, 49, 77, 472, 92, 60, fg),
        art(id, 41, 168, 446, 261),
        ...list.flatMap(([topic, description], i) => {
            const x = 538 + (i % 2) * 308,
                y = 31 + Math.floor(i / 2) * 185;
            return [
                panel(i === 0 ? accent : white, x, y, 289, 169),
                type(topic, x + 22, y + 17, 247, 57, 32, i === 0 ? reverse : ink),
                type(description, x + 22, y + 75, 247, 77, 23, i === 0 ? reverse : ink, regular),
            ];
        }),
    ];
}
export function path(t, id, tag, title, items) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 49, 23, 655, 45, 25, accent),
        type(title, 44, 72, 732, 116, 72, fg),
        art(id, 785, 3, 324, 218),
        panel(white, 0, 220, 1180, 201),
        ...items.flatMap(([topic, copy], i) => {
            const x = 50 + i * 375;
            return [
                label(index(i), x, 248, 54, 45, accent, reverse, 22),
                type(topic, x + 69, 244, 253, 55, 31, ink),
                type(copy, x, 307, 341, 84, 24, ink, regular),
            ];
        }),
    ];
}
export function sequence(t, tag, title, items) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        heading(tag, 25, 24, accent),
        heading(title, 69, 63, fg),
        ...items.flatMap(([id, topic, description], i) => {
            const x = 35 + i * 375;
            return [
                panel(i === 1 ? accent : white, x, 173, 358, 215),
                art(id, x + 110, 178, 138, 109),
                type(topic, x + 8, 285, 342, 46, 30, i === 1 ? reverse : ink, center),
                type(description, x + 8, 336, 342, 35, 21, i === 1 ? reverse : ink, {
                    ...regular,
                    ...center,
                }),
            ];
        }),
    ];
}

// 일정, 주제별 비교, 선택 과목
export function compare(t, tag, title, columns) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        heading(tag, 21, 22, accent),
        heading(title, 59, 56, fg),
        ...columns.flatMap(([id, topic, description], i) => {
            const x = 44 + 554 * i;
            return [
                panel(i ? white : accent, x, 159, 538, 228),
                art(id, x + 311, 182, 215, 193),
                type(topic, x + 25, 192, 286, 65, 42, i ? ink : reverse),
                type(description, x + 26, 272, 291, 84, 25, i ? ink : reverse, regular),
            ];
        }),
    ];
}
export function timetable(t, id, tag, title, rows) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 48, 32, 515, 51, 24, accent),
        type(title, 44, 90, 512, 89, 59, fg),
        art(id, 100, 187, 358, 273),
        ...rows.flatMap(([time, topic], i) => [
            label(time, 581, 45 + 117 * i, 150, 96, accent, reverse, 25),
            label(topic, 731, 45 + 117 * i, 408, 96, white, ink, 28),
        ]),
    ];
}
export function desk(t, id, tag, title, rows, action) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        panel(white, 33, 30, 1114, 361),
        art(id, 774, 38, 359, 337),
        label(tag, 68, 53, 229, 46, accent, reverse, 22),
        type(title, 65, 115, 702, 87, 56, ink),
        ...rows.map((row, i) => type('✓   ' + row, 72, 209 + 49 * i, 659, 45, 27, ink, regular)),
        label(action, 876, 323, 213, 51, fg, bg, 23, '/boards'),
    ];
}
export function quiz(t, id, subject, question, method, detail) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        label(subject, 45, 31, 1090, 56, fg, bg, 23),
        art(id, 45, 89, 325, 322),
        type('Q.', 388, 107, 98, 105, 67, accent, { font: 'serif' }),
        type(question, 490, 96, 631, 119, 42, fg),
        label('풀이', 395, 238, 88, 49, accent, reverse, 24),
        type(method, 503, 227, 608, 66, 30, fg),
        type(detail, 395, 312, 706, 59, 25, fg, regular),
    ];
}
export function number(t, id, tag, numberText, unit, point, topics) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 79, 31, 642, 55, 26, fg),
        type(numberText, 44, 102, 259, 151, 92, accent, { font: 'mono', align: 'right' }),
        type(unit, 326, 113, 448, 125, 70, fg),
        type(point, 79, 263, 646, 60, 28, fg, regular),
        art(id, 778, 1, 355, 342),
        ...topics.map((text, i) =>
            label(
                text,
                20 + i * 384,
                342,
                371,
                67,
                i === 1 ? accent : fg,
                i === 1 ? reverse : bg,
                26,
            ),
        ),
    ];
}
export function strip(t, tag, title, topics, footer) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        heading(tag, 17, 22, accent),
        heading(title, 56, 59, fg),
        ...topics.flatMap(([id, text], i) => [
            art(id, 60 + 277 * i, 135, 220, 137),
            type(text, 35 + 277 * i, 274, 277, 55, 28, fg, center),
        ]),
        ribbon(footer, accent, reverse),
    ];
}
export function sides(t, ids, tag, title, copy) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        art(ids[0], -58, 85, 338, 336),
        art(ids[1], 901, 85, 338, 336),
        label(tag, 431, 64, 318, 46, accent, reverse, 23),
        type(title, 278, 124, 624, 167, 64, fg, center),
        type(copy, 298, 306, 584, 67, 25, fg, { ...regular, ...center }),
    ];
}
export function note(t, id, tag, title, detail, subtopics) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 67, 30, 639, 51, 24, accent),
        type(title, 62, 94, 690, 96, 67, fg),
        type(detail, 66, 205, 652, 70, 26, fg, regular),
        art(id, 756, 20, 393, 380),
        ...subtopics.map((point, i) =>
            label(
                point,
                66 + 215 * i,
                311,
                201,
                60,
                i === 0 ? accent : fg,
                i === 0 ? reverse : bg,
                24,
            ),
        ),
    ];
}

// 한 명 또는 여러 명을 소개할 때, 장면과 설명을 서로 다른 상자로 둔다.
export function profile(t, id, tag, title, intro, items) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        panel(accent, 40, 35, 358, 352),
        art(id, 49, 53, 340, 334),
        type(tag, 447, 36, 682, 40, 23, accent),
        type(title, 441, 79, 690, 86, 57, fg),
        type(intro, 447, 168, 677, 55, 26, fg, regular),
        ...items.flatMap(([tag, value], i) => [
            label(tag, 449, 251 + i * 74, 114, 55, accent, reverse, 22),
            type(value, 591, 251 + i * 74, 537, 55, 25, fg),
        ]),
    ];
}
export function faculty(t, tag, title, people) {
    const [bg, fg, accent, reverse] = tones[t];
    const width = people.length === 3 ? 356 : 460;
    return [
        panel(bg),
        heading(tag, 18, 24, accent),
        heading(title, 55, 53, fg),
        ...people.flatMap(([id, name, area], i) => {
            const x = 590 - (people.length * width) / 2 + i * width;
            return [
                art(id, x + width / 2 - 130, 125, 260, 265),
                label(name + '  ·  ' + area, x + 13, 343, width - 26, 57, accent, reverse, 24),
            ];
        }),
    ];
}
export function pair(t, ids, tag, title, summary, details) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 44, 32, 525, 54, 24, accent),
        type(title, 40, 95, 586, 157, 61, fg),
        type(summary, 45, 262, 572, 70, 27, fg, regular),
        art(ids[1], 818, 21, 375, 385),
        art(ids[0], 547, 45, 383, 368),
        ribbon(details, accent, reverse),
    ];
}
export function badge(t, id, tag, title, copy, items) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        heading(tag, 20, 24, accent),
        heading(title, 63, 57, fg),
        art(id, 449, 132, 282, 297),
        ...items.flatMap(([text, detail], i) => {
            const x = i ? 768 : 57;
            return [
                label(text, x, 177, 355, 55, accent, reverse, 25),
                type(detail, x, 243, 355, 94, 25, fg, { ...regular, ...center }),
            ];
        }),
        label(copy, 416, 358, 348, 50, accent, reverse, 23),
    ];
}
export function tutorCard(t, id, eyebrow, name, area, quote, extra) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        panel(accent, 725, 0, 455, 421),
        art(id, 712, 0, 461, 421),
        type(eyebrow, 55, 40, 626, 50, 23, accent),
        type(name, 50, 117, 352, 98, 72, fg),
        label(area, 425, 136, 225, 56, accent, reverse, 23),
        type(quote, 55, 230, 639, 81, 31, fg),
        type(extra, 55, 327, 637, 55, 24, fg, regular),
    ];
}
export function portrait(t, id, tag, name, motto, items) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        panel(accent, 0, 303, 1180, 118),
        art(id, 745, 0, 415, 421),
        type(tag, 62, 29, 649, 51, 26, accent),
        type(name, 54, 81, 684, 109, 76, fg, { font: 'serif' }),
        type(motto, 59, 195, 661, 83, 31, fg),
        ...items.map((text, i) => type(text, 58 + 218 * i, 327, 208, 68, 27, reverse)),
    ];
}
export function interview(t, id, tag, name, question, answer) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        label(tag, 0, 0, 1180, 69, accent, reverse, 27),
        art(id, 43, 78, 337, 343),
        label(name, 52, 341, 320, 56, fg, bg, 24),
        type('Q', 405, 102, 84, 94, 69, accent, { font: 'serif' }),
        type(question, 493, 97, 611, 111, 40, fg),
        type('A', 405, 228, 84, 94, 69, accent, { font: 'serif' }),
        type(answer, 495, 228, 617, 129, 28, fg, regular),
    ];
}

// 글쓰기 수업과 강사 안내에 공통으로 쓰는 좌우 분할 노트
export function journal(t, id, tag, title, subtitle, lines) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 48, 28, 487, 42, 24, accent),
        type(title, 43, 79, 538, 90, 52, fg),
        art(id, 128, 159, 341, 277),
        panel(white, 593, 28, 548, 365),
        label(subtitle, 623, 56, 485, 57, accent, reverse, 26),
        ...lines.flatMap(([key, copy], i) => [
            type(key, 633, 149 + i * 110, 446, 40, 24, ink),
            type(copy, 633, 194 + i * 110, 459, 50, 26, ink, regular),
        ]),
    ];
}
export function briefing(t, id, tag, title, points) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 47, 30, 687, 43, 24, accent),
        type(title, 43, 87, 731, 89, 58, fg),
        ...points.flatMap(([head, text], i) => [
            label(head, 47, 194 + i * 68, 148, 54, accent, reverse, 24),
            type(text, 216, 194 + i * 68, 505, 54, 26, fg),
        ]),
        art(id, 729, 14, 430, 407),
    ];
}
export function chalkTalk(t, id, tag, title, idea, detail) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        type(tag, 54, 31, 652, 43, 24, accent),
        type(title, 49, 88, 743, 92, 66, fg),
        label(idea, 54, 198, 625, 74, accent, reverse, 30),
        type(detail, 55, 301, 613, 79, 26, fg, regular),
        art(id, 754, 0, 414, 421),
    ];
}
export function stages(t, id, tag, title, items) {
    const [bg, fg, accent, reverse] = tones[t];
    return [
        panel(bg),
        label(tag, 0, 0, 1180, 65, accent, reverse, 25),
        art(id, 23, 79, 383, 342),
        type(title, 430, 89, 709, 85, 55, fg),
        ...items.flatMap(([subject, detail], i) => [
            type(index(i), 435, 199 + i * 67, 64, 51, 27, accent, { font: 'mono' }),
            type(subject, 506, 196 + i * 67, 165, 54, 27, fg),
            type(detail, 693, 196 + i * 67, 450, 54, 25, fg, regular),
        ]),
    ];
}
