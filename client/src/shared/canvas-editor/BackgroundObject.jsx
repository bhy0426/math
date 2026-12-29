import { canvasWidth, canvasHeight } from '../../../../shared/banner-layout.mjs';
import { photoUrl } from './CanvasView';

export const bannerAsset = (name) =>
    name === '' ? 'cover-book' : name === 'qna' ? 'cover-note' : name;

export function backgroundBox(value = {}) {
    const photo = value.image && value.image !== 'none';
    const color = !value.color || value.color === 'transparent' ? '#ffffff' : value.color;
    return {
        kind: 'image',
        layer: 'background',
        image: photo ? value.image : 'solid:' + color,
        x: 0,
        y: 0,
        width: canvasWidth,
        height: canvasHeight,
        fit: value.fit || 'cover',
        alt: photo ? '배경 사진' : '배경색',
        ...(photo &&
            (value.x != null || value.y != null) && {
                design: { focusX: value.x ?? 50, focusY: value.y ?? 50 },
            }),
    };
}
export default function BackgroundObject({ boxes, select, create, disabled, value, surface }) {
    const i = boxes.findIndex((b) => b.layer);
    return (
        <div className="gallery-tools">
            <strong>배경 객체</strong>
            <button
                type="button"
                disabled={i < 0 && disabled}
                onClick={() => (i < 0 ? create(surfaceLayers(surface, value)) : select(i))}
            >
                {i < 0 ? '배경 객체로 편집' : '배경 객체 선택'}
            </button>
            {i < 0 && disabled && <span>상자 공간이 부족합니다.</span>}
        </div>
    );
}

export function PhotoChoices({ choose }) {
    return (
        <div className="gallery-tools">
            {['cover-book', 'cover-note', 'ding-book', 'ding-note'].map((image, i) => {
                const alt = ['수학 교재', '질문 노트', '띵수학 교재', '띵수학 노트'][i];
                return (
                    <button type="button" key={image} onClick={() => choose({ image, alt })}>
                        <img src={photoUrl(image)} alt={alt} />
                    </button>
                );
            })}
        </div>
    );
}

export function surfaceColor(surface) {
    const target =
        surface?.querySelector('.academy-qna, .page-intro, .teacher-hero, .notice-invite') ??
        surface;
    const rgb = target && getComputedStyle(target).backgroundColor.match(/\d+/g);
    return rgb && rgb[3] !== '0'
        ? '#' +
              rgb
                  .slice(0, 3)
                  .map((n) => Number(n).toString(16).padStart(2, '0'))
                  .join('')
        : '#ffffff';
}

function surfaceLayers(surface, value) {
    if (value?.image || value?.image === null) return [backgroundBox(value)];
    const base = backgroundBox({ color: value?.color ?? surfaceColor(surface) });
    if (surface?.querySelector('.notice-invite'))
        return [
            base,
            {
                ...backgroundBox({ image: 'letters', fit: 'contain' }),
                x: 733,
                width: 382,
                alt: '편지',
            },
        ];
    const intro = surface?.querySelector('.page-intro[data-default]');
    if (!intro) return [base];
    const page = intro.closest('[data-page]')?.dataset.page;
    const image = { courses: 'ding-book', info: 'ding-note' }[page];
    if (!image) return [base];
    return [backgroundBox({ image, x: page === 'courses' ? 75 : 50 })];
}
