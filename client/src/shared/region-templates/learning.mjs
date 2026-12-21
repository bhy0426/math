import {
    type,
    panel,
    label,
    picture,
    regular,
    center,
    white,
    blue,
    ink,
    green,
    template,
} from './parts.mjs';

export default [
    template(
        'calendar',
        '중등반 주간 시간표',
        {
            title: 'Multicolored weekly planner with todo list',
            url: 'https://onplanners.com/template/multicolored-weekly-planner-with-todo-list',
            note: '요일별 세로 열의 머리글에 다른 색을 쓰고 그 아래에 시간별 일정을 나열했다.',
        },
        panel('#edf6f7'),
        type('중등반 주간 시간표', 51, 21, 767, 83, 57, '#10374a'),
        type('수학  ·  1학기', 847, 44, 280, 50, 28, '#146174', { align: 'right' }),
        label('시간', 53, 124, 204, 58, '#10374a'),
        label('17:00', 53, 187, 204, 86, white, ink, 34),
        label('18:30', 53, 278, 204, 86, white, ink, 34),
        ...[
            ['월 · 수', '개념 수업', '유형 연습', '#9a5210'],
            ['화 · 목', '유형 연습', '개념 수업', '#285491'],
            ['금', '주간 평가', '오답 풀이', '#ae345c'],
        ].flatMap(([day, first, second, color], index) => {
            const x = 262 + index * 290;
            return [
                label(day, x, 124, 285, 58, color),
                label(first, x, 187, 285, 86, white, ink, 30),
                label(second, x, 278, 285, 86, white, ink, 30),
            ];
        }),
    ),

    template(
        'study',
        '이차함수의 꼭짓점 찾기',
        {
            title: 'Characteristics of Quadratic Functions',
            url: 'https://slidesgo.com/theme/characteristics-of-quadratic-functions',
            note: '노란 모눈 배경과 굵은 단원 제목, 핵심 용어를 번호로 나눈 차례를 참고했다.',
        },
        panel('#ffeb93'),
        picture('parabola', '포물선의 꼭짓점과 대칭축, 접선', 655, 14, 468, 390),
        type('이차함수의 꼭짓점', 55, 39, 620, 93, 67, '#253737'),
        type('y = a(x − p)² + q   (a ≠ 0)', 58, 132, 592, 90, 47, '#9e351b', { font: 'serif' }),
        label('01', 59, 257, 65, 49, '#263f3a'),
        type('꼭짓점의 좌표는 (p, q)', 143, 249, 520, 63, 35, '#263f3a'),
        label('02', 59, 320, 65, 49, '#263f3a'),
        type('대칭축의 방정식은 x = p', 143, 312, 520, 63, 35, '#263f3a'),
    ),

    template(
        'plan',
        '집중과 휴식 타이머',
        {
            title: 'Pomodoro Task Tracker Template',
            url: 'https://onplanners.com/templates/pomodoro-task-tracker',
            note: '우선순위가 높은 과제와 시작·종료 시각을 묶고 휴식 구간을 따로 표시했다.',
        },
        panel('#fff2df'),
        panel('#ae3027', 0, 0, 437, 421),
        type('집중 학습', 44, 40, 345, 67, 45, white),
        type('25분', 40, 106, 359, 131, 96, '#fff6a4'),
        type('집중한 뒤에는\n5분간 쉬어 가세요.', 47, 259, 363, 108, 36, white, regular),
        type('오늘의 목표   /   방정식 10문제', 502, 44, 640, 73, 38, '#592f2b'),
        ...[
            ['16:00 — 16:25', '풀이 연습'],
            ['16:25 — 16:30', '짧은 휴식'],
            ['16:30 — 16:55', '채점과 오답 정리'],
        ].flatMap(([time, task], i) => [
            label(time, 506, 146 + i * 77, 279, 63, i === 1 ? '#f5d684' : white, '#592f2b', 30),
            type(task, 820, 146 + i * 77, 317, 63, 32, '#592f2b'),
        ]),
    ),

    template(
        'calendar',
        '여섯 날의 수업 노트',
        {
            title: 'Purple and Yellow Tone Lesson Plan Template',
            url: 'https://www.visme.co/templates/education/purple-and-yellow-tone-lesson-plan-1425283402/',
            note: '보라색 바탕에 노란 제목과 메모 표식을 배치하고 오른쪽은 밝은 요일 칸으로 나눴다.',
        },
        panel('#44357b'),
        type('한 주 수업 노트', 42, 40, 304, 62, 37, '#ffed8a', center),
        picture('stationery', '노트와 필기구', 41, 102, 298, 251),
        ...[
            '월   약수와 배수',
            '화   소인수분해',
            '수   최대공약수',
            '목   최소공배수',
            '금   응용 문제',
            '토   주간 평가',
        ].map((lesson, i) =>
            label(
                lesson,
                366 + (i % 2) * 394,
                40 + Math.floor(i / 2) * 86,
                379,
                75,
                '#fff9e8',
                '#432969',
                32,
            ),
        ),
        label('준비물', 366, 313, 150, 65, '#ffed8a', '#332858', 28),
        type('필기구와 오답 노트를 꼭 챙겨 오세요.', 536, 313, 600, 65, 29, white),
    ),

    template(
        'study',
        '각의 크기 비교',
        {
            title: 'Math Subject for Middle School – 7th Grade: Plane Geometry & Similarity',
            url: 'https://slidesgo.com/theme/math-subject-for-middle-school-7th-grade-plane-geometry-similarity',
            note: '각의 종류를 그림과 이름으로 짝지어 비교하는 각도 수업 예시를 참고했다.',
        },
        panel('#fff8ef'),
        type('각의 크기 비교', 58, 27, 695, 77, 54, '#282148'),
        type('직각을 기준으로 구분해요.', 675, 39, 447, 55, 29, '#633daa', { align: 'right' }),
        picture('angles', '왼쪽부터 예각, 직각, 둔각', 50, 111, 1080, 171),
        ...['예각   45°', '직각   90°', '둔각   135°'].map((name, i) =>
            label(
                name,
                74 + i * 360,
                307,
                312,
                73,
                ['#ffd568', '#aee7fb', '#ffae94'][i],
                '#282148',
                36,
            ),
        ),
    ),

    template(
        'calendar',
        '야간 자습실 이용 시간',
        {
            title: 'Cosmic Themed Lesson Plan Template',
            url: 'https://www.visme.co/templates/education/cosmic-themed-lesson-plan-1425283396/',
            note: '밤하늘 색 바탕과 노란 제목을 쓰고 우주 삽화 곁에 밝은 시간 정보 칸을 뒀다.',
        },
        panel('#101736'),
        picture('orbit', '빛나는 고리 모양의 기하 곡면', 18, 19, 463, 385),
        type('야간 자습실', 533, 40, 577, 94, 68, '#ffe375'),
        label('평일 저녁', 539, 153, 181, 76, '#d4fb60', ink, 30),
        label('19:00 — 22:00', 720, 153, 408, 76, white, ink, 46),
        label('토요일', 539, 239, 181, 76, '#d4fb60', ink, 30),
        label('16:00 — 19:00', 720, 239, 408, 76, white, ink, 46),
        type('일요일과 공휴일은 쉽니다.', 539, 334, 578, 48, 27, '#c7d3ff', regular),
    ),

    template(
        'study',
        '등식의 성질로 풀기',
        {
            title: 'An Introduction to Algebra: Variables, Expressions, and Equations',
            url: 'https://slidesgo.com/theme/an-introduction-to-algebra-variables-expressions-and-equations',
            note: '보라색 강조와 함께 방정식의 양변에 적용한 연산을 순서대로 보여 주는 풀이 예시.',
        },
        panel('#eeeaff'),
        type('일차방정식 풀기', 54, 27, 799, 93, 61, '#342554'),
        label('등식의 성질', 887, 43, 237, 57, '#5833b4', white, 27),
        ...[
            ['주어진 식', '3x + 6 = 18'],
            ['양변에서 6 빼기', '3x = 12'],
            ['양변을 3으로 나누기', 'x = 4'],
        ].flatMap(([step, formula], i) => [
            type(step, 55 + 375 * i, 143, 320, 57, 28, '#513288', center),
            label(
                formula,
                55 + 375 * i,
                214,
                320,
                137,
                i === 2 ? '#5833b4' : white,
                i === 2 ? white : '#342554',
                46,
            ),
        ]),
        type('→', 375, 243, 55, 75, 41, '#5833b4', center),
        type('→', 750, 243, 55, 75, 41, '#5833b4', center),
    ),

    template(
        'plan',
        '한 학기 목표 세 가지',
        {
            title: 'Semester Goals Template',
            url: 'https://onplanners.com/templates/semester-goals',
            note: '한 학기의 목표 세 가지를 각각 번호로 구분하고 보조 우선순위를 별도로 제시한다.',
        },
        panel('#e7f1dc'),
        panel('#0d514a', 0, 0, 446, 421),
        type('이번 학기\n세 가지 목표', 44, 51, 376, 174, 59, white),
        type('가장 먼저 할 일', 50, 276, 349, 45, 26, '#d5f28c'),
        type('복습 시간 정하기', 50, 317, 366, 57, 34, white),
        ...[
            '수업 당일에 개념 정리하기',
            '매주 서술형 세 문제 풀기',
            '한 달에 한 번 오답 다시 풀기',
        ].flatMap((goal, i) => [
            label('0' + (i + 1), 492, 52 + i * 113, 82, 82, '#c7e597', '#0d514a', 33),
            type(goal, 599, 52 + i * 113, 552, 82, 36, '#0d514a'),
        ]),
    ),

    template(
        'calendar',
        '과제 마감 달력',
        {
            title: 'Assignment Tracker Template',
            url: 'https://onplanners.com/templates/assignment-tracker',
            note: '과목과 과제, 제출 기한을 한 묶음으로 읽게 하고 메모를 별도로 둔 구성.',
        },
        panel('#fbf4ed'),
        type('과제 마감 달력', 48, 24, 730, 82, 56, '#4f2724'),
        type('제출 전 풀이 과정을 확인하세요.', 681, 41, 447, 52, 26, '#903b2f', {
            align: 'right',
        }),
        ...[
            ['03. 09', '중등 기본', '교재 12~15쪽'],
            ['03. 11', '중등 심화', '서술형 1~4번'],
            ['03. 13', '고등 수학', '주간 오답 노트'],
        ].flatMap(([date, course, task], i) => {
            const x = 50 + 365 * i;
            return [
                label(date, x, 130, 344, 96, i === 0 ? '#ac3625' : '#5e2e29', white, 53),
                label(course, x, 226, 344, 64, white, '#8b392c', 26),
                label(task, x, 290, 344, 84, white, '#3d2420', 34),
            ];
        }),
    ),

    template(
        'study',
        '직선의 기울기',
        {
            title: 'Characteristics of Linear Functions',
            url: 'https://slidesgo.com/theme/characteristics-of-linear-functions',
            note: '흰 바탕과 모눈 위의 직선, 가로와 세로의 변화량을 구분하는 설명을 참고했다.',
        },
        panel('#f9fcff'),
        picture('slope', '오른쪽으로 4, 위로 2만큼 이동하는 직선', 33, 16, 456, 380),
        label('일차함수', 548, 48, 165, 44, blue, white, 24),
        type('직선의 기울기', 540, 106, 591, 86, 65, '#183457'),
        type(
            'x가 4만큼 증가할 때\ny는 2만큼 증가합니다.',
            548,
            199,
            563,
            96,
            34,
            '#183457',
            regular,
        ),
        type('기울기 = 2 ÷ 4 = 0.5', 545, 307, 596, 75, 47, blue),
    ),

    template(
        'calendar',
        '개강일 교실 안내',
        {
            title: 'Class Info Template',
            url: 'https://onplanners.com/templates/class-info',
            note: '수업명과 강의실, 요일, 수업 시간, 평가 날짜를 한 장에 모은 강좌 정보표.',
        },
        panel('#152d4a'),
        panel('#ffe578', 709, 0, 471, 421),
        type('개강일 안내', 52, 40, 615, 70, 42, '#ffe578'),
        type('중등 심화반', 47, 109, 633, 113, 84, white),
        type('화 · 목요일     18:00 — 19:30', 54, 265, 620, 66, 36, white),
        type('첫 진단 평가   3월 10일', 54, 332, 614, 45, 26, '#b7d3ed', regular),
        type('강의실', 752, 57, 386, 64, 34, '#152d4a', center),
        type('302호', 732, 130, 425, 141, 96, '#152d4a', center),
        type('본관 3층', 755, 295, 380, 62, 35, '#152d4a', center),
    ),

    template(
        'study',
        '직각삼각형의 세 변',
        {
            title: 'Trigonometry – Math – 11th Grade',
            url: 'https://slidesgo.com/theme/trigonometry-math-11th-grade',
            note: '파스텔 색면 위에 삼각비 도해를 두고 핵심 내용을 짧은 목록으로 정리한 구성.',
        },
        panel('#f4efff'),
        type('삼각비의 뜻', 55, 35, 585, 92, 66, '#302754'),
        type('주황색으로 표시한 각을 기준으로 봐요.', 60, 135, 618, 62, 30, '#393160', regular),
        ...[
            ['sin', '높이 ÷ 빗변', '#ae3227'],
            ['cos', '밑변 ÷ 빗변', '#006b59'],
            ['tan', '높이 ÷ 밑변', '#5d37ab'],
        ].flatMap(([ratio, expression, color], i) => [
            label(ratio, 62, 213 + i * 56, 110, 48, color, white, 28),
            type(expression, 196, 213 + i * 56, 364, 48, 33, '#302754'),
        ]),
        picture('triangle', '각과 세 변의 위치를 색으로 표시한 직각삼각형', 671, 13, 465, 388),
    ),

    template(
        'plan',
        '일주일 복습 체크리스트',
        {
            title: 'Weekly planner with habit tracker',
            url: 'https://onplanners.com/template/weekly-planner-with-habit-tracker',
            note: '주간 목표 밑에 요일별 할 일과 습관 확인 칸을 모으고 메모 공간을 분리했다.',
        },
        panel('#fff4cd'),
        type('이번 주 복습 체크', 48, 30, 647, 83, 60, '#15372b'),
        type('목표   /   하루에 한 가지씩', 712, 46, 418, 54, 29, green, { align: 'right' }),
        ...['개념 읽기', '예제 풀기', '채점하기', '질문 남기기', '다시 풀기'].flatMap((task, i) => [
            label(
                ['월요일', '화요일', '수요일', '목요일', '금요일'][i],
                49 + 218 * i,
                141,
                208,
                58,
                green,
                white,
                26,
            ),
            label('□  ' + task, 49 + 218 * i, 199, 208, 83, white, '#18372c', 27),
        ]),
        type('금요일까지 남은 질문은 Q&A에 올려 주세요.', 55, 314, 787, 67, 30, '#18372c', regular),
        label('질문 남기기  →', 885, 315, 244, 65, '#ffe154', ink, 27, '/info#qna'),
    ),

    template(
        'calendar',
        '도형 단원 진도표',
        {
            title: 'Geometry Basics for High School Infographics',
            url: 'https://slidesgo.com/theme/geometry-basics-for-high-school-infographics',
            note: '보라와 주황을 쓴 단원별 수업 일정표와 입체도형 삽화의 조합.',
        },
        panel('#fff4db'),
        picture('solids', '입체도형 단원에서 다루는 구와 다면체', 689, 19, 469, 384),
        type('입체도형 진도표', 54, 33, 653, 90, 59, '#492c7a'),
        ...['다면체와 회전체', '기둥과 뿔의 겉넓이', '구의 겉넓이와 부피'].flatMap((unit, i) => [
            label(
                i + 1 + '주차',
                57,
                145 + 78 * i,
                135,
                62,
                i === 0 ? '#fcad5d' : '#55378a',
                i === 0 ? ink : white,
                28,
            ),
            type(unit, 217, 145 + 78 * i, 482, 62, 37, '#33284a'),
        ]),
    ),

    template(
        'study',
        '도형에 따른 넓이 공식',
        {
            title: 'Pôster de fórmula matemática básica com formas e cores do arco-íris',
            url: 'https://www.storyboardthat.com/pt/storyboards/pt-examples/poster-de-formula-matematica-basica-com-formas-e-cores-do-arco-iris',
            note: '도형별로 색을 달리하고 각 그림 바로 옆에 넓이 공식을 붙인 교실 게시용 포스터.',
        },
        panel('#fffcf5'),
        type('도형의 넓이', 48, 22, 1084, 68, 52, '#192235', center),
        picture('areas', '삼각형과 평행사변형의 높이, 원의 반지름', 80, 103, 1020, 160),
        ...[
            ['삼각형', '밑변 × 높이 ÷ 2', '#ffc0a2'],
            ['평행사변형', '밑변 × 높이', '#afeadf'],
            ['원', '반지름 × 반지름 × π', '#fff292'],
        ].flatMap(([shape, area, color], i) => [
            label(shape, 91 + i * 340, 283, 318, 44, color, ink, 24),
            type(area, 81 + i * 340, 330, 338, 65, 31, ink, center),
        ]),
    ),

    template(
        'calendar',
        '토요 보강 수업표',
        {
            title: 'Info Table Lesson Plan Template',
            url: 'https://www.visme.co/templates/education/info-table-lesson-plan-1425283393/',
            note: '붉은 제목과 옅은 색면으로 구획을 만들고 준비물과 수업 정보를 분리했다.',
        },
        panel('#fff7f3'),
        type('토요 보강', 49, 36, 343, 89, 64, '#a53328'),
        label('준비물', 52, 160, 302, 54, '#ac3c33', white, 27),
        label('지난주 시험지와\n오답 노트', 52, 218, 302, 144, '#ffddd6', '#66221e', 31),
        label('시간', 406, 49, 189, 57, '#ac3c33'),
        label('수업', 595, 49, 238, 57, '#ac3c33'),
        label('과제', 833, 49, 295, 57, '#ac3c33'),
        ...[
            ['10:00', '중등 기초', '교재 23쪽'],
            ['13:00', '중등 심화', '서술형 2문제'],
            ['15:00', '고등 수학', '모의고사 1회'],
        ].flatMap(([time, course, task], i) => [
            label(time, 406, 108 + i * 87, 189, 85, '#ffddd6', '#66221e', 31),
            label(course, 595, 108 + i * 87, 238, 85, white, ink, 29),
            label(task, 833, 108 + i * 87, 295, 85, white, '#4c5566', 28),
        ]),
    ),

    template(
        'study',
        '인수분해 한 문제',
        {
            title: 'Advanced Algebra – Math – 12th Grade',
            url: 'https://slidesgo.com/theme/advanced-algebra-math-12th-grade',
            note: '인수분해할 다항식을 먼저 보여 주고 답 후보를 나열하는 객관식 문제 페이지.',
        },
        panel('#143268'),
        label('오늘의 한 문제', 58, 44, 231, 55, '#d8fc78', '#143268', 26),
        type('다음 식을 인수분해하면?', 54, 124, 699, 81, 47, white),
        type('x² − 5x + 6', 55, 210, 629, 127, 87, '#d8fc78', { font: 'serif' }),
        ...['(x − 2)(x − 3)', '(x + 2)(x + 3)', '(x − 1)(x − 6)'].flatMap((choice, i) => [
            label(['A', 'B', 'C'][i], 730, 63 + i * 103, 69, 86, '#cad8ff', '#143268', 32),
            label(choice, 799, 63 + i * 103, 325, 86, white, '#143268', 36),
        ]),
    ),

    template(
        'plan',
        '오늘의 학습 기록',
        {
            title: 'Study Session Template',
            url: 'https://onplanners.com/templates/study-session',
            note: '학습 목표와 실제 수행량, 달성률을 비교하고 별도의 복기 공간을 둔 구성.',
        },
        panel('#e0f1ff'),
        type('오늘의 학습 기록', 51, 36, 713, 77, 57, '#173e70'),
        type('일차방정식  /  응용 문제', 57, 131, 641, 57, 33, '#173e70', regular),
        type('목표  20문제      완료  16문제', 56, 219, 675, 63, 35, '#173e70'),
        panel('#abc9e7', 57, 295, 625, 23),
        panel(blue, 57, 295, 500, 23),
        type('다음 시간에는 남은 네 문제부터 풀어요.', 57, 336, 679, 49, 27, '#304e76', regular),
        panel('#174acb', 752, 0, 428, 421),
        type('목표 달성률', 798, 96, 334, 61, 35, white, center),
        type('80%', 776, 157, 378, 143, 96, '#faff9f', center),
    ),

    template(
        'calendar',
        '방학 집중반 하루 일과',
        {
            title: 'Weekly hourly planner with notes section',
            url: 'https://onplanners.com/template/weekly-hourly-planner-with-notes-section',
            note: '시간별로 세로로 내려 읽는 일정표를 오전과 오후로 나누고 별도 메모란을 뒀다.',
        },
        panel('#fff4df'),
        type('방학 집중반 하루 일과', 57, 24, 657, 83, 56, '#382b24'),
        type('메모   /   12시부터 점심시간', 719, 42, 394, 55, 26, '#7c4323', { align: 'right' }),
        label('오전', 57, 126, 512, 59, '#1f6252', white, 29),
        label('오후', 601, 126, 512, 59, '#933d22', white, 29),
        ...[
            ['09:30', '개념 수업'],
            ['11:00', '기본 문제 풀이'],
            ['13:00', '심화 문제 풀이'],
            ['14:30', '오답 정리'],
        ].flatMap(([time, task], i) => {
            const x = i < 2 ? 57 : 601;
            const y = 190 + (i % 2) * 92;
            return [
                label(time, x, y, 152, 87, i < 2 ? '#d2e9db' : '#f8ccac', ink, 35),
                label(task, x + 152, y, 360, 87, white, ink, 33),
            ];
        }),
    ),

    template(
        'study',
        '칠교로 배우는 합동',
        {
            title: 'Concepts Template',
            url: 'https://onplanners.com/templates/concepts',
            note: '개념명과 정의를 나누고 마지막에 관찰한 내용을 덧붙이는 개념 학습지.',
        },
        panel('#fff9dd'),
        picture('tangram', '칠교 일곱 조각으로 만든 새', 18, 16, 462, 385),
        type('도형의 합동', 516, 37, 608, 87, 61, '#243143'),
        type(
            '모양과 크기가 같아서\n포개면 완전히 겹치는 두 도형',
            521,
            142,
            613,
            104,
            36,
            '#243143',
            regular,
        ),
        label('관찰', 521, 287, 100, 59, '#bb431f', white, 26),
        type('합동인 조각을 찾아보세요.', 644, 281, 493, 71, 33, '#8a2a0d'),
    ),
];
