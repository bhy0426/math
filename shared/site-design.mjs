import { number, choice, color, background, check } from './object-design.mjs';

// 메뉴의 주소·권한은 라우터가 정한다. 외부 CSS나 임의의 선택자는 저장하지 않는다.
const group = (fields) => (value) => check(value, fields);
const paint = group({ color, bg: background });
const menu = group({
    font: choice('sans', 'serif', 'mono'),
    size: number(12, 28),
    weight: number(300, 900),
    padding: number(0, 32),
    spacing: number(-2, 6),
    normal: paint,
    hover: paint,
    pressed: paint,
    selected: paint,
});
const headerFields = {
    background: color,
    line: color,
    height: number(60, 144),
    logoWidth: number(100, 240),
    gap: number(0, 80),
    menus: group({
        home: menu,
        info: menu,
        courses: menu,
        boards: menu,
        academy: menu,
        teacher: menu,
        qna: menu,
    }),
};
const bannerFields = {
    transition: choice('none', 'fade', 'slide', 'zoom'),
    duration: number(100, 2000),
    indicator: choice('dot', 'bar', 'number'),
    indicatorColor: color,
    activeColor: color,
    cta: group({ normal: paint, hover: paint }),
};
export function validateHeader(value) {
    if (!check(value, headerFields)) throw new Error('헤더와 메뉴 설정을 확인하세요.');
    return value;
}
export function validateBannerDesign(value) {
    if (!check(value, bannerFields)) throw new Error('배너 디자인 설정을 확인하세요.');
    return value;
}

// 마지막 값을 지우면 상위 항목도 제거해 기존 문서와 같은 모양으로 되돌린다.
export function setOption(value, key, next) {
    const copy = { ...value };
    if (next === undefined) delete copy[key];
    else copy[key] = next;
    return Object.keys(copy).length ? copy : undefined;
}
