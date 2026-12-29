import { createContext } from 'react';
import { mainNavigation, introLinks } from './site-navigation';

export const SiteLayout = createContext(null);
const menuIds = { '/': 'home', '/info': 'info', '/courses': 'courses', '/boards': 'boards' };
const subIds = { '/info': 'academy', '/info/teacher': 'teacher', '/info/qna': 'qna' };
export const menuOptions = [
    ...mainNavigation.map((item) => ({ ...item, id: menuIds[item.to] })),
    ...introLinks.map((item) => ({ ...item, id: subIds[item.to], child: true })),
];
const fonts = {
    sans: 'Pretendard, sans-serif',
    serif: 'Batang, serif',
    mono: 'Consolas, monospace',
};

const px = (n) => (n === undefined ? undefined : n + 'px');
export function headerStyle(header) {
    if (!header) return;
    return {
        backgroundColor: header.background,
        borderBottomColor: header.line,
        '--header-height': px(header.height),
        '--logo-width': px(header.logoWidth),
        '--nav-gap': px(header.gap),
    };
}
export function menuStyle(value) {
    if (!value) return;
    const style = {
        fontFamily: fonts[value.font],
        fontSize: px(value.size),
        fontWeight: value.weight,
        paddingInline: px(value.padding),
        letterSpacing: px(value.spacing),
    };
    for (const state of ['normal', 'hover', 'pressed', 'selected']) {
        const paint = value[state];
        if (!paint) continue;
        style['--' + state + '-ink'] = paint.color;
        style['--' + state + '-bg'] = paint.bg;
    }
    return style;
}
export function navigationStyle(header, item, sub = false) {
    const id = (sub ? subIds : menuIds)[item.to];
    return menuStyle(header?.menus?.[id]);
}
