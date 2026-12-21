import { type, label, panel, picture, regular, center, white, ink } from './parts.mjs';

// 템플릿을 고를 때만 사용하는 배치 함수. 배치가 끝난 뒤에는 모두 독립된 글과 그림이다.
const descriptions = {
    learnfraction: '여덟 조각 중 주황 세 칸과 파랑 세 칸을 칠한 원',
    learncircle: '반지름과 호가 표시된 사분원',
    learnblocks: '직육면체에서 작은 정육면체를 하나 꺼낸 모습',
    learnpythagoras: '직각삼각형 세 변 위의 크기가 다른 정사각형',
    angles: '세 종류의 각',
    areas: '삼각형과 평행사변형, 원',
    books: '겹쳐 둔 교재',
    chalk: '수학 기호가 그려진 칠판',
    clips: '테이프를 붙인 메모지',
    compass: '컴퍼스와 삼각자',
    calendarcard: '날짜를 표시한 달력',
    watch: '시간을 표시하는 시계',
    mentor: '엄지를 든 선생님',
    notepad: '스프링 노트',
    parabola: '꼭짓점이 표시된 포물선',
    slope: '직선의 기울기를 나타낸 그림',
    solids: '정육면체와 구',
    stationery: '모눈 노트와 필기구',
    steps: '계단 위로 튀는 공',
    tangram: '칠교 조각으로 만든 새',
    triangle: '색으로 변을 나눈 직각삼각형',
    tutor: '책을 든 선생님',
};

function art(name, x, y, w, h) {
    return picture(name, descriptions[name], x, y, w, h);
}

// 행과 열이 독립된 시간표. 첫 열은 시간, 첫 행은 요일 또는 차시다.
export function timetable(paper, accent, title, columns, rows) {
    const width = Math.floor(1080 / columns.length);
    const height = Math.floor(221 / rows.length);
    return [
        panel(paper),
        type(title, 50, 21, 1080, 76, 55, ink, center),
        ...columns.map((c, i) => label(c, 50 + i * width, 114, width - 4, 54, accent, white, 28)),
        ...rows.flatMap((row, j) =>
            row.map((cell, i) =>
                label(
                    cell,
                    50 + i * width,
                    172 + j * height,
                    width - 4,
                    height - 4,
                    i === 0 ? accent : white,
                    i === 0 ? white : ink,
                    30,
                ),
            ),
        ),
    ];
}

// 제목 옆의 메모와 오른쪽의 시간·내용 대응표
export function ledger(paper, accent, title, memo, entries) {
    const height = Math.floor(338 / entries.length);
    return [
        panel(paper),
        type(title, 49, 39, 389, 151, 53, accent),
        type(memo, 53, 219, 367, 142, 31, ink, regular),
        ...entries.flatMap(([key, value], i) => [
            label(key, 458, 43 + i * height, 202, height - 6, accent, white, 29),
            label(value, 662, 43 + i * height, 465, height - 6, white, ink, 31),
        ]),
    ];
}

// 날짜별 작은 카드. 보조 정보가 있는 칸은 둘째 줄을 추가한다.
export function columns(paper, accent, title, items, footer) {
    const width = Math.floor(1090 / items.length);
    return [
        panel(paper),
        type(title, 51, 25, 1060, 83, 58, accent),
        ...items.flatMap(([key, value, more], i) => {
            const x = 50 + i * width;
            return [
                label(key, x, 127, width - 10, 57, accent, white, 27),
                label(value, x, 184, width - 10, more ? 85 : 130, white, ink, 32),
                ...(more ? [label(more, x, 269, width - 10, 45, white, accent, 24)] : []),
            ];
        }),
        type(footer, 52, 328, 1075, 65, 29, ink, regular),
    ];
}

// 양쪽에 같은 무게로 배치한 두 가지 시간대·개념·계획
export function compare(paper, accent, title, items) {
    return [
        panel(paper),
        type(title, 50, 22, 1080, 78, 54, accent, center),
        ...items.flatMap(([heading, main, detail], i) => {
            const x = 49 + i * 548;
            return [
                label(heading, x, 120, 532, 60, i ? ink : accent, white, 28),
                label(main, x, 180, 532, 106, white, accent, 43),
                label(detail, x, 286, 532, 89, white, ink, 27),
            ];
        }),
    ];
}

export function register(paper, accent, title, tag, rows) {
    const dy = Math.floor(276 / rows.length);
    return [
        panel(paper),
        label(title, 0, 0, 822, 98, accent, white, 47),
        label(tag, 822, 0, 358, 98, ink, white, 28),
        ...rows.flatMap(([left, middle, right], i) => {
            const y = 122 + i * dy;
            return [
                label(left, 50, y, 173, dy - 5, accent, white, 26),
                label(middle, 226, y, 570, dy - 5, white, ink, 30),
                label(right, 799, y, 330, dy - 5, white, accent, 27),
            ];
        }),
    ];
}

export function board(paper, accent, title, items) {
    const cols = items.length / 2;
    const step = Math.floor(1095 / cols);
    return [
        panel(paper),
        type(title, 50, 21, 1080, 75, 51, accent, center),
        ...items.flatMap(([day, text], i) => {
            const x = 49 + (i % cols) * step,
                y = 107 + Math.floor(i / cols) * 143;
            return [
                label(day, x, y, step - 13, 45, accent, white, 24),
                label(text, x, y + 45, step - 13, 83, white, ink, 30),
            ];
        }),
    ];
}

// 칠판, 일러스트처럼 좌우 여백에 시각 정보가 많은 배경용
export function blackboard(title, kicker, answer) {
    return [
        art('chalk', 0, 0, 1180, 421),
        type(kicker, 205, 57, 770, 62, 31, '#ceead8', center),
        type(title, 194, 128, 792, 124, 74, white, center),
        type(answer, 200, 267, 780, 81, 37, '#fff28c', center),
    ];
}

export function illustrated(paper, accent, title, tag, drawing, rows, side) {
    const x = side === 'left' ? 497 : 51;
    const dy = Math.floor(197 / rows.length);
    return [
        panel(paper),
        art(drawing, side === 'left' ? 28 : 726, 28, 426, 365),
        type(tag, x, 30, 610, 51, 28, accent),
        type(title, x - 2, 83, 650, 92, 57, ink),
        ...rows.flatMap(([key, text], i) => [
            label(key, x, 193 + i * dy, 161, dy - 9, accent, white, 26),
            type(text, x + 181, 193 + i * dy, 465, dy - 9, 30, ink),
        ]),
    ];
}

export function panelNotes(paper, accent, title, graphic, rows) {
    const dy = Math.floor(344 / rows.length);
    return [
        panel(paper),
        panel(accent, 0, 0, 427, 421),
        type(title, 29, 24, 369, 103, 40, white, center),
        art(graphic, 64, 139, 299, 245),
        ...rows.flatMap(([topic, body], i) => [
            type(topic, 478, 42 + i * dy, 657, 38, 27, accent),
            type(body, 478, 80 + i * dy, 664, dy - 42, 32, ink),
        ]),
    ];
}

export function note(paper, accent, title, lead, items, footer) {
    const dy = Math.floor(210 / items.length);
    return [
        panel(paper),
        panel(white, 41, 24, 1098, 375),
        type(title, 72, 43, 715, 72, 51, accent),
        type(lead, 793, 49, 315, 56, 26, ink, { align: 'right' }),
        ...items.flatMap(([key, value], i) => [
            label(key, 73, 121 + i * dy, 225, dy - 5, accent, white, 25),
            type(value, 324, 121 + i * dy, 779, dy - 5, 30, ink),
        ]),
        type(footer, 75, 335, 1019, 50, 24, accent, regular),
    ];
}

// 좌·우로 바꿀 수 있는 큰 숫자와 세부 문구
export function spotlight(paper, accent, title, eyebrow, number, caption, body, side) {
    const x = side === 'left' ? 527 : 57,
        bx = side === 'left' ? 0 : 721;
    return [
        panel(paper),
        panel(accent, bx, 0, 459, 421),
        type(number, bx + 24, 90, 411, 134, 86, white, center),
        type(caption, bx + 18, 239, 423, 72, 32, white, center),
        type(eyebrow, x, 44, 591, 56, 29, accent),
        type(title, x - 4, 109, 624, 126, 59, ink),
        type(body, x, 263, 611, 109, 33, ink, regular),
    ];
}

export function steps(paper, accent, title, items, caption) {
    const w = Math.floor(1090 / items.length);
    return [
        panel(paper),
        type(title, 51, 22, 1080, 85, 55, ink),
        ...items.flatMap(([head, body], i) => {
            const x = 50 + i * w;
            return [
                label(String(i + 1).padStart(2, '0'), x, 125, 69, 57, accent),
                type(head, x + 84, 125, w - 101, 57, 30, accent),
                label(body, x, 193, w - 14, 109, white, ink, 30),
            ];
        }),
        type(caption, 51, 324, 1076, 59, 27, ink, regular),
    ];
}

// 하단에 그림 또는 행동 지침을 두는 한 장짜리 자료
export function cover(paper, accent, title, tag, body, caption, drawing, side) {
    const x = side === 'left' ? 534 : 61;
    return [
        panel(paper),
        art(drawing, side === 'left' ? 26 : 675, 13, 485, 395),
        label(tag, x, 51, 249, 51, accent, white, 24),
        type(title, x - 4, 113, 601, 98, 65, ink),
        type(body, x, 212, 589, 99, 32, ink, regular),
        type(caption, x, 323, 584, 61, 29, accent),
    ];
}

export function bigDate(paper, accent, title, date, sub, entries) {
    const dy = Math.floor(250 / entries.length);
    return [
        panel(paper),
        type(date, 44, 15, 403, 144, 96, accent),
        type(title, 52, 163, 417, 104, 45, ink),
        type(sub, 55, 291, 412, 90, 27, accent, regular),
        panel(white, 507, 37, 626, 346),
        ...entries.flatMap(([day, event], i) => [
            type(day, 547, 82 + i * dy, 173, dy, 30, accent),
            type(event, 720, 82 + i * dy, 385, dy, 31, ink),
        ]),
    ];
}

export function indexCards(paper, accent, title, description, rows, side) {
    const edge = side === 'left' ? 43 : 518;
    const x = side === 'left' ? 713 : 45;
    return [
        panel(paper),
        type(title, x, 42, 424, 142, 52, ink),
        type(description, x + 3, 221, 405, 149, 30, accent, regular),
        ...rows.map((text, i) =>
            label(
                text,
                edge + (i % 2) * 314,
                48 + Math.floor(i / 2) * 169,
                301,
                156,
                i === 0 ? accent : white,
                i === 0 ? white : ink,
                31,
            ),
        ),
    ];
}

export function checklist(paper, accent, title, drawing, entries, side) {
    const x = side === 'left' ? 450 : 46;
    const dy = Math.floor(270 / entries.length);
    return [
        panel(paper),
        art(drawing, side === 'left' ? 40 : 775, 48, 359, 325),
        type(title, x, 26, 682, 80, 53, accent),
        ...entries.flatMap((text, i) => [
            label('□', x, 120 + i * dy, 65, dy - 6, accent, white, 30),
            label(text, x + 68, 120 + i * dy, 609, dy - 6, white, ink, 28),
        ]),
    ];
}

export function timeline(paper, accent, title, items) {
    const dy = Math.floor(334 / items.length);
    return [
        panel(paper),
        type(title, 46, 27, 358, 188, 53, accent),
        ...items.flatMap(([key, text], i) => {
            const y = 43 + i * dy;
            return [
                label(key, 408, y, 180, dy - 4, accent, white, 27),
                type(text, 628, y, 513, dy - 4, 31, ink),
            ];
        }),
    ];
}

export function gridNote(paper, accent, title, notes, items) {
    const width = Math.floor(758 / items.length);
    return [
        panel(paper),
        type(title, 48, 22, 1080, 77, 54, ink),
        ...items.flatMap(([day, task], i) => [
            label(day, 48 + i * width, 121, width - 10, 56, accent, white, 27),
            label(task, 48 + i * width, 177, width - 10, 197, white, ink, 28),
        ]),
        label(notes[0], 825, 121, 307, 56, ink, white, 26),
        label(notes[1], 825, 177, 307, 197, white, accent, 29),
    ];
}

export function pairedList(paper, accent, title, columns) {
    return [
        panel(paper),
        type(title, 52, 20, 1070, 79, 55, ink, center),
        ...columns.flatMap(([head, ...data], i) => {
            const x = 54 + i * 546,
                dy = Math.floor(215 / data.length);
            return [
                label(head, x, 110, 525, 55, i === 0 ? accent : ink, white, 28),
                ...data.map((row, j) => label(row, x, 171 + j * dy, 525, dy - 5, white, ink, 28)),
            ];
        }),
    ];
}

export function equation(paper, accent, title, tag, expression, explanation, example) {
    return [
        panel(paper),
        type(title, 55, 27, 750, 82, 51, ink),
        label(tag, 860, 38, 259, 54, accent, white, 26),
        label(expression, 55, 136, 523, 214, accent, white, 53),
        type(explanation, 625, 122, 519, 132, 34, ink),
        type(example, 625, 260, 508, 98, 32, accent, regular),
    ];
}

export function flashcard(paper, accent, title, kicker, main, tip, drawing) {
    return [
        panel(paper),
        art(drawing, 32, 34, 343, 325),
        label(kicker, 429, 44, 227, 51, accent, white, 25),
        type(title, 425, 106, 690, 77, 51, ink),
        type(main, 425, 183, 695, 114, 52, accent),
        type(tip, 429, 309, 698, 77, 27, ink, regular),
    ];
}

export function sheet(paper, accent, title, topic, tasks, guide) {
    return [
        panel(white),
        panel(accent, 0, 0, 32, 421),
        type(title, 78, 24, 760, 87, 55, ink),
        type(topic, 864, 39, 254, 60, 27, accent, { align: 'right' }),
        ...tasks.flatMap(([number, question], i) => {
            const x = 78 + (i % 2) * 530,
                y = 125 + Math.floor(i / 2) * 88;
            return [
                label(number, x, y, 62, 72, accent, white, 24),
                label(question, x + 62, y, 442, 72, paper, ink, 29),
            ];
        }),
        type(guide, 80, 320, 1048, 69, 27, accent, regular),
    ];
}

export function deck(paper, accent, title, items) {
    const w = Math.floor(1095 / items.length);
    return [
        panel(paper),
        type(title, 48, 17, 1084, 83, 54, accent, center),
        ...items.flatMap(([graphic, head, sub], i) => {
            const x = 47 + i * w;
            return [
                panel(white, x, 112, w - 12, 277),
                art(graphic, x + 28, 116, w - 68, 148),
                type(head, x + 5, 271, w - 22, 48, 30, ink, center),
                type(sub, x + 4, 322, w - 20, 49, 25, accent, center),
            ];
        }),
    ];
}

export function band(paper, accent, title, meta, items) {
    return [
        panel(paper),
        type(title, 54, 27, 1057, 92, 63, accent),
        type(meta, 58, 116, 1060, 63, 31, ink, regular),
        panel(accent, 0, 210, 1180, 211),
        ...items.flatMap(([tag, text], i) => {
            const w = Math.floor(1090 / items.length);
            return [
                type(tag, 48 + i * w, 243, w - 10, 48, 26, white, center),
                type(text, 48 + i * w, 296, w - 10, 76, 39, white, center),
            ];
        }),
    ];
}

// 목표량과 완료량을 나란히 놓는 자기 점검표
export function tracker(paper, accent, title, rows) {
    const dy = Math.floor(213 / rows.length);
    return [
        panel(paper),
        type(title, 52, 23, 1070, 79, 56, accent),
        label('학습 항목', 52, 117, 405, 59, ink),
        label('목표', 464, 117, 329, 59, ink),
        label('완료', 800, 117, 328, 59, accent),
        ...rows.flatMap(([goal, target, actual], i) => [
            label(goal, 52, 182 + i * dy, 405, dy - 5, white, ink, 28),
            label(target, 464, 182 + i * dy, 329, dy - 5, white, ink, 28),
            label(actual, 800, 182 + i * dy, 328, dy - 5, white, accent, 30),
        ]),
    ];
}

export function progress(paper, accent, title, focus, rows) {
    return [
        panel(paper),
        type(title, 46, 33, 490, 154, 53, accent),
        type(focus, 50, 239, 442, 126, 31, ink, regular),
        ...rows.flatMap(([labelText, percent], i) => {
            const y = 42 + i * 122;
            return [
                type(labelText, 546, y, 420, 56, 32, ink),
                type(percent + '%', 971, y, 154, 56, 34, accent, { align: 'right' }),
                panel(white, 546, y + 63, 578, 21),
                panel(accent, 546, y + 63, Math.round((578 * percent) / 100), 21),
            ];
        }),
    ];
}

export function habits(paper, accent, title, items, tip) {
    const w = Math.floor(1094 / items.length);
    return [
        panel(paper),
        type(title, 52, 19, 1085, 85, 55, ink),
        ...items.flatMap(([day, habit], i) => {
            const x = 50 + i * w;
            return [
                label(day, x, 122, w - 12, 58, accent, white, 26),
                label('□', x, 180, w - 12, 62, white, accent, 38),
                label(habit, x, 242, w - 12, 66, white, ink, 26),
            ];
        }),
        type(tip, 50, 327, 1076, 53, 27, accent, center),
    ];
}

export function reminders(paper, accent, title, tasks, summary) {
    const dy = Math.floor(248 / tasks.length);
    return [
        panel(paper),
        type(title, 49, 21, 1080, 77, 55, accent),
        ...tasks.flatMap(([level, task], i) => [
            label(level, 55, 122 + i * dy, 147, dy - 6, accent, white, 25),
            label(task, 207, 122 + i * dy, 522, dy - 6, white, ink, 28),
        ]),
        art('clips', 762, 16, 367, 386),
        type(summary, 798, 127, 286, 173, 29, ink, center),
    ];
}

export function twoChecks(paper, accent, title, groups) {
    return [
        panel(paper),
        label(title, 0, 0, 1180, 92, accent, white, 47),
        ...groups.flatMap(([head, ...items], i) => {
            const x = 58 + i * 549;
            return [
                type(head, x, 110, 513, 69, 35, ink),
                ...items.map((text, j) =>
                    type('□  ' + text, x, 185 + j * 60, 510, 59, 30, ink, regular),
                ),
            ];
        }),
    ];
}

export function taskStrip(paper, accent, title, drawing, items) {
    return [
        panel(paper),
        type(title, 57, 24, 1060, 78, 56, accent),
        art(drawing, 57, 108, 300, 269),
        ...items.flatMap(([name, task], i) => {
            const x = 407 + (i % 2) * 371,
                y = 112 + Math.floor(i / 2) * 143;
            return [
                label(name, x, y, 353, 47, accent, white, 24),
                label(task, x, y + 47, 353, 76, white, ink, 28),
            ];
        }),
    ];
}

// 그림이나 보충 설명이 필요한 예시는 본문과 여백을 나눈다.
// 원본 상자를 바꾸지 않아 완성된 템플릿의 모든 조각은 따로 편집할 수 있다.
function fitBody(boxes, width, height, left, top) {
    const sx = width / 1180,
        sy = height / 421;
    return boxes.map((box) => ({
        ...box,
        x: left + Math.round(box.x * sx),
        y: top + Math.round(box.y * sy),
        width: Math.max(32, Math.round(box.width * sx)),
        height: Math.round(box.height * sy),
        ...(box.kind === 'text' && { size: Math.round(box.size * Math.min(sx, sy)) }),
    }));
}

export function side(position, drawing, caption, boxes) {
    const x = position === 'left' ? 0 : 910;
    return [
        ...fitBody(boxes, 910, 421, position === 'left' ? 270 : 0, 0),
        panel('#fcfaf6', x, 0, 270, 421),
        art(drawing, x + 18, 52, 234, 235),
        type(caption, x + 9, 298, 252, 70, 26, ink, center),
    ];
}

export function ribbon(position, heading, caption, boxes) {
    const y = position === 'top' ? 0 : 348;
    return [
        ...fitBody(boxes, 1180, 348, 0, position === 'top' ? 73 : 0),
        label(heading, 0, y, 229, 73, ink, white, 27),
        label(caption, 229, y, 951, 73, '#fbfaf4', ink, 26),
    ];
}
