// 페이지 원본과 새 상자가 같은 스타일과 상태 규칙을 사용한다.
import './object-design.css';
export const shadows = {
    none: 'none',
    soft: '0 2px 7px #14293b20',
    raised: '0 6px 18px #14293b31',
    deep: '0 12px 28px #14293b45',
};
const asPx = (v) => v + 'px';
const effects = {
    color: (v) => v,
    bg: (v) => v,
    borderColor: (v) => v,
    radius: asPx,
    shadow: (v) => shadows[v],
    opacity: (v) => v / 100,
    zoom: (v) => v / 100,
};
export function designStyle(design, mode) {
    const style = {};
    const tokens = [];
    if (design) {
        const d = design;
        if (d.radius != null) style.borderRadius = asPx(d.radius);
        if (d.shadow) style.boxShadow = shadows[d.shadow];
        if (d.opacity != null) style.opacity = d.opacity / 100;
        if (d.tracking != null) style.letterSpacing = asPx(d.tracking);
        if (d.leading != null) style.lineHeight = d.leading / 100;
        if (d.transition != null && !mode) {
            style.transitionProperty =
                'background-color,color,border-color,border-radius,box-shadow,scale,opacity';
            style.transitionDuration = d.transition + 'ms';
        }
        if (d.motion && d.motion !== 'none' && !mode) {
            tokens.push(d.motion);
            style['--object-time'] = (d.duration ?? 450) + 'ms';
        }
        for (const state of ['hover', 'active']) {
            for (const [key, convert] of Object.entries(effects)) {
                const v = d[state]?.[key];
                if (v == null) continue;
                const name = state + '-' + key;
                tokens.push(name);
                style['--fx-' + name] = convert(v);
            }
        }
        if (d.lineColor) style.textDecorationColor = d.lineColor;
        if (d.lineWidth != null) style.textDecorationThickness = asPx(d.lineWidth);
        if (d.lineOffset != null) style.textUnderlineOffset = asPx(d.lineOffset);
        if (d.line) {
            style.textDecorationLine = d.line === 'none' ? 'none' : 'underline';
            style.textDecorationStyle =
                { dot: 'dotted', dashed: 'dashed', curve: 'wavy' }[d.line] ?? 'solid';
        }
    }
    return {
        style,
        attrs: {
            'data-object-fx': tokens.join(' ') || undefined,
            'data-show-state': mode || undefined,
        },
    };
}

export function imageStyle(d = {}, portrait = false) {
    const css = {};
    if (d.focusX != null || d.focusY != null) {
        if (portrait) {
            if (d.focusX != null) css.left = d.focusX + '%';
            if (d.focusY != null) css.setCrop = -d.focusY + '%';
        } else css.objectPosition = (d.focusX ?? 50) + '% ' + (d.focusY ?? 50) + '%';
    }
    if (d.crop != null) {
        css.scale = String(d.crop / 100);
        css.transformOrigin = (d.focusX ?? 50) + '% ' + (d.focusY ?? 50) + '%';
    }
    if (d.fade != null)
        css.maskImage = d.fade
            ? 'linear-gradient(to ' +
              { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[d.edge ?? 'left'] +
              ', transparent, black ' +
              d.fade +
              '%)'
            : 'none';
    return css;
}
function assign(node, style) {
    for (const [key, v] of Object.entries(style)) {
        if (key.startsWith('--')) node.style.setProperty(key, v);
        else node.style[key] = v;
    }
}
// 선택선은 원래 요소와 분리한다. 임시 상태를 그려도 문서에 미리보기 값을 남기지 않는다.
export function paintDesign(node, p, mode, undo) {
    const d = p.design ?? {};
    const card = node.hasAttribute('data-card-caption') && node.closest('[data-card]');
    if (card && (d.card || d.hover?.card || d.active?.card)) {
        const saved = card.style.cssText;
        const shown = designStyle(
            {
                transition: d.transition,
                hover: { bg: d.hover?.card },
                active: { bg: d.active?.card },
            },
            mode,
        );
        if (d.card) card.style.backgroundColor = d.card;
        assign(card, shown.style);
        for (const [key, v] of Object.entries(shown.attrs)) if (v) card.setAttribute(key, v);
        undo.push(() => {
            card.style.cssText = saved;
            for (const key of Object.keys(shown.attrs)) card.removeAttribute(key);
        });
    }
    const marker = node.matches('[data-piece="slogan"]') && node.querySelector('em');
    const { style, attrs } = designStyle(d, mode);
    if (marker) {
        for (const k of Object.keys(style))
            if (k.startsWith('textDecoration') || k === 'textUnderlineOffset') delete style[k];
        if (d.line)
            style['--mark-line'] =
                { none: 'none', dashed: 'dashed', dot: 'dotted' }[d.line] ?? 'solid';
        if (d.line) style['--mark-round'] = d.line === 'curve' ? '50%' : '0%';
        if (d.lineColor) style['--mark-color'] = d.lineColor;
        if (d.lineWidth != null) style['--mark-width'] = asPx(d.lineWidth);
        if (d.lineAngle != null) style['--mark-angle'] = d.lineAngle + 'deg';
        if (d.lineOffset != null) style['--mark-offset'] = asPx(d.lineOffset);
    }
    if (d.hover?.zoom || d.active?.zoom || d.motion) {
        if (getComputedStyle(node).display === 'inline') style.display = 'inline-block';
    }
    // 사진의 투명도·애니메이션이 이전/다음 버튼까지 가리지 않게 한다.
    const photo = node.matches('img') ? node : node.querySelector('img');
    const target = photo || node;
    if (photo && photo !== node) {
        const old = photo.style.cssText;
        undo.push(() => {
            photo.style.cssText = old;
        });
    }
    assign(target, style);
    for (const [key, value] of Object.entries(attrs)) {
        if (value) {
            target.setAttribute(key, value);
            undo.push(() => target.removeAttribute(key));
        }
    }
    if (!photo) return;
    const portrait = node.matches('.portrait-layer') && !photo.matches('.custom-portrait');
    const { setCrop, ...image } = imageStyle(d, portrait);
    if (setCrop) photo.style.setProperty('--crop', setCrop);
    if (d.radius != null) image.borderRadius = asPx(d.radius);
    if (d.crop > 100 && photo !== node) node.style.overflow = 'hidden';
    if (d.crop > 100 && photo === node) image.clipPath = 'inset(' + (1 - 100 / d.crop) * 50 + '%)';
    assign(photo, image);
}
