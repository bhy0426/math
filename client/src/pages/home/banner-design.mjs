// 반응형 문구와 자유 상자의 첫 버튼은 같은 색을 따른다.
export function bannerColors(item) {
    const ding = item.image.startsWith('ding-');
    const normal = item.design?.cta?.normal;
    const hover = item.design?.cta?.hover;
    return {
        normal: {
            color: normal?.color ?? '#ffffff',
            bg: normal?.bg ?? (ding ? '#211f1c' : '#112846'),
        },
        hover: {
            color: hover?.color ?? '#ffffff',
            bg: hover?.bg ?? (ding ? '#c33b0f' : '#064fbe'),
        },
    };
}
export function bannerStyle(design) {
    if (!design) return;
    return {
        '--banner-duration': design.duration ? design.duration + 'ms' : undefined,
        '--marker-color': design.indicatorColor,
        '--marker-active': design.activeColor,
    };
}
export function buttonStyle(item) {
    if (!item.design?.cta) return;
    const { normal, hover } = bannerColors(item);
    return {
        '--cta-ink': normal.color,
        '--cta-fill': normal.bg,
        '--cta-hover-ink': hover.color,
        '--cta-hover-fill': hover.bg,
    };
}
