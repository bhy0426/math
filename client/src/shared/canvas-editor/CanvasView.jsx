import { bindObjectEvents, canvasEntries } from './object-events';
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { designStyle, imageStyle } from './object-design';
import { Link } from 'react-router-dom';
import { GalleryActions, useGalleryScope, usePhotoStep } from './GalleryActions';
import { canvasTarget } from '../../../../shared/banner-links.mjs';
import {
    appearanceDefaults,
    boxBounds,
    canvasWidth,
    canvasHeight,
    maxTextLength,
    maxButtonLength,
    imageFit,
    isPresetImage,
    panelColor,
    shortcutImages,
} from '../../../../shared/banner-layout.mjs';

import { resizeHandle, rotationHandle } from './geometry.mjs';
import textbooks from '../../assets/site/textbooks.webp';
import questions from '../../assets/site/questions.webp';
import './canvas-view.css';

import school from '../../assets/site/school.svg';
import teacher from '../../assets/site/ding-mark.png';
import play from '../../assets/site/play.svg';
import question from '../../assets/site/qna.svg';
import news from '../../assets/site/news.svg';
import { mobileBoxes } from './mobile-boxes.mjs';
import letters from '../../assets/site/letters.svg';
import book from '../../assets/site/ding-book.svg';
import note from '../../assets/site/ding-note.svg';
const photos = {
    letters,
    'cover-book': textbooks,
    'cover-note': questions,
    'ding-book': book,
    'ding-note': note,
    textbooks,
    questions,
    'shortcut-school': school,
    'shortcut-teacher': teacher,
    'shortcut-play': play,
    'shortcut-question': question,
    'shortcut-news': news,
};
export function shortcutIcon(to) {
    return photos[shortcutImages[to]];
}
const art = import.meta.glob('../../assets/templates/*.svg', {
    eager: true,
    query: '?url&no-inline',
    import: 'default',
});
for (const [path, url] of Object.entries(art)) photos[path.split('/').pop().slice(0, -4)] = url;

export const photoUrl = (name) => (isPresetImage(name) ? photos[name] : name);

const fonts = {
    sans: 'inherit',
    serif: 'Batang, "Noto Serif KR", serif',
    mono: 'Consolas, "Courier New", monospace',
};

// 부모가 높이까지 정하면 안에 들어 있는 배너·문서·상자도 같은 기준으로 맞춘다.
export const CanvasFit = createContext('width');
export const CanvasPagePath = createContext('/');

// 공통 작업 영역의 좌표계를 그대로 축소해서 편집과 공개 화면의 줄바꿈·위치를 일치시킨다.
export default function CanvasView(props) {
    const parent = useContext(GalleryActions);
    const local = useGalleryScope(null, props.boxes);
    return (
        <GalleryActions.Provider
            value={parent?.native || props.joined || parent?.hasSlides ? parent : local}
        >
            <CanvasFrame {...props} />
        </GalleryActions.Provider>
    );
}
// 원본 페이지의 빈 여백은 아래쪽 배경에 전달하고 입력·링크·기능 버튼은 그대로 둔다.
export function Underlay({ boxes, editing, preview }) {
    const layer = useRef(null);
    useLayoutEffect(() => {
        const el = layer.current,
            root = el?.parentElement;
        if (!root || editing) return;
        let current = null;
        function find(e) {
            if (
                !e.target.closest('.region-native') ||
                e.target.closest(
                    'a,button,input,select,textarea,label,[data-piece],form,summary,[data-own-click],[role=button],[role=link]',
                )
            )
                return null;
            return [...el.querySelectorAll('.canvas-box')].reverse().find((node) => {
                const r = node.getBoundingClientRect();
                return (
                    !node.hasAttribute('data-rule-hidden') &&
                    e.clientX >= r.left &&
                    e.clientX <= r.right &&
                    e.clientY >= r.top &&
                    e.clientY <= r.bottom
                );
            });
        }
        function move(e) {
            const next = e.type === 'pointerleave' ? null : find(e);
            if (next === current) return;
            current?.dispatchEvent(
                new PointerEvent('pointerleave', { pointerType: e.pointerType }),
            );
            current = next;
            current?.dispatchEvent(
                new PointerEvent('pointerenter', { pointerType: e.pointerType }),
            );
        }
        function click(e) {
            const node = find(e);
            if (
                e.defaultPrevented ||
                !node?.matches('a,button,[data-condition-source],[data-own-click]')
            )
                return;
            e.preventDefault();
            node.click();
        }
        root.addEventListener('pointermove', move);
        root.addEventListener('pointerdown', move);
        root.addEventListener('pointerleave', move);
        root.addEventListener('click', click);
        return () => {
            root.removeEventListener('pointermove', move);
            root.removeEventListener('pointerdown', move);
            root.removeEventListener('pointerleave', move);
            root.removeEventListener('click', click);
        };
    }, [editing, boxes]);

    if (!boxes?.some((b) => b.layer)) return null;
    return (
        <div className="canvas-underlay" ref={layer}>
            <CanvasFrame overlay joined underlay boxes={boxes} preview={preview || editing} />
        </div>
    );
}
function CanvasFrame({
    underlay = false,
    boxes,
    controls,
    preview = false,
    joined = false,
    compact = false,
    overlay = false,
    background,
    pause,
    defaultTarget = background?.to,
}) {
    const frame = useRef(null);
    useLayoutEffect(() => {
        if (controls || joined || !boxes.some((b) => b.rules)) return;
        return bindObjectEvents(canvasEntries(frame.current, boxes), new Map(), preview);
    }, [boxes, controls, joined, preview]);
    const [scale, setScale] = useState(1);
    const [heightFactor, setHeightFactor] = useState(1);
    const constrained = useContext(CanvasFit) === 'contain' && !controls && !compact && !overlay;
    useLayoutEffect(() => {
        const element = frame.current;
        const fit = () => {
            if (!element.clientWidth) return;
            const widthScale = element.clientWidth / canvasWidth;
            if (overlay) setHeightFactor((element.clientHeight || 1) / canvasHeight / widthScale);
            else setHeightFactor(1);
            setScale(
                constrained && element.clientHeight
                    ? Math.min(widthScale, element.clientHeight / canvasHeight)
                    : widthScale,
            );
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(element);
        return () => observer.disconnect();
    }, [constrained, overlay]);
    // 목록 제목과 바로가기는 상자 아래의 빈 공간을 접어 원래 목록과 다음 영역을 가리지 않는다.
    const height = compact
        ? Math.min(
              canvasHeight,
              Math.max(48, ...boxes.map(boxBounds).map((b) => Math.ceil(b.y + b.height) + 8)),
          )
        : canvasHeight;
    const guides = controls?.guides;
    const display =
        !controls && !overlay && scale * canvasWidth <= 560 ? mobileBoxes(boxes, scale) : boxes;
    return (
        <div
            className={background ? 'canvas-frame canvas-links' : 'canvas-frame'}
            ref={frame}
            style={compact ? { aspectRatio: canvasWidth + ' / ' + height } : undefined}
        >
            <div
                className="canvas-surface"
                style={{
                    width: canvasWidth,
                    height: canvasHeight * heightFactor,
                    transform: 'scale(' + scale + ')',
                }}
                onPointerDown={controls?.clear}
            >
                {display.map((box, i) =>
                    (underlay && !box.layer) || (joined && !underlay && box.layer) ? null : (
                        <CanvasBox
                            key={i}
                            index={i}
                            outline={overlay && controls && box.layer}
                            box={
                                overlay
                                    ? {
                                          ...box,
                                          y: box.y * heightFactor,
                                          height: box.height * heightFactor,
                                      }
                                    : box
                            }
                            controls={controls}
                            scale={scale}
                            stageHeight={canvasHeight * heightFactor}
                            link={
                                controls || (preview && !box.link?.action)
                                    ? null
                                    : box.link === undefined &&
                                        box.rules?.some((r) => r.event === 'click')
                                      ? null
                                      : box.link === undefined
                                        ? background
                                        : box.link
                            }
                            pause={pause}
                            defaultTarget={defaultTarget}
                        />
                    ),
                )}
                {guides?.x != null && <i className="guide-vertical" style={{ left: guides.x }} />}
                {guides?.y != null && (
                    <i className="guide-horizontal" style={{ top: guides.y * heightFactor }} />
                )}
            </div>
        </div>
    );
}

function CanvasBox({
    box,
    outline,
    index,
    controls,
    scale,
    stageHeight,
    link,
    pause,
    defaultTarget,
}) {
    const currentPhoto = usePhotoStep(box, controls);
    const label = useRef(null);
    const picked = controls?.selected.includes(index);
    const writing = controls?.writing === index;
    const button = box.kind === 'button';
    const photo = box.kind === 'image';
    const preset = photo && isPresetImage(currentPhoto.image);
    const fit = photo && imageFit(box);
    const fill = photo && panelColor(box.image);
    const inherited = box.link === undefined;
    const linkedButton = button && (inherited ? defaultTarget : box.link?.to);
    const gallery = useContext(GalleryActions);
    const slide = link?.action && gallery?.label;
    const Tag = slide ? 'button' : link?.to ? Link : 'div';
    const navigation = link?.to && {
        to: canvasTarget(link.to),
        target: link.newTab ? '_blank' : undefined,
        rel: link.newTab ? 'noopener noreferrer' : undefined,
        onFocus: pause,
        tabIndex: inherited && !button ? -1 : undefined,
        'aria-label': (photo ? box.alt : box.text) + (link.newTab ? ' (새 탭)' : ''),
    };
    const { rotation, borderStyle, borderColor, borderWidth, fillOpacity } = {
        ...appearanceDefaults,
        ...box,
    };
    const alpha = Math.round((fillOpacity * 255) / 100)
        .toString(16)
        .padStart(2, '0');
    const simulated = controls ? (picked ? controls.mode : 'base') : undefined;
    const design = designStyle(box.design, simulated);
    const style = {
        '--hit-padding': Math.max(0, ((box.touchSize ?? 44) / scale - box.height) / 2) + 'px',
        left: box.x,
        top: box.y,
        width: box.width,
        height: box.height,
        fontFamily: fonts[box.font],
        fontWeight: box.bold ? 750 : 450,
        fontStyle: box.italic ? 'italic' : 'normal',
        textDecoration: box.underline ? 'underline' : 'none',
        textAlign: box.align,
        color: box.color,
        transform: rotation ? 'rotate(' + rotation + 'deg)' : undefined,
        borderStyle,
        borderWidth,
        borderColor,
        backgroundColor:
            fill ||
            (!box.highlight || box.highlight === 'transparent'
                ? 'transparent'
                : box.highlight + alpha),
        ...design.style,
    };

    // 지정한 크기로 들어가지 않는 긴 문구는 상자 안에 맞춰 표시한다.
    useLayoutEffect(() => {
        const node = label.current;
        if (!node) return;
        const mobile = !writing && scale * canvasWidth <= 560 && !box.part;
        node.style.lineHeight = mobile ? '1.04' : '';
        node.style.letterSpacing = mobile ? '-0.035em' : '';
        const desired = box.mobileSize ?? (button || box.link?.to || box.link?.action ? 14 : 12);
        let size =
            writing && box.part
                ? box.size / scale
                : mobile
                  ? Math.max(box.size, Math.round(desired / scale))
                  : box.size;
        node.style.fontSize = size + 'px';
        while (
            size > (writing ? 12 : 6) &&
            (node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight)
        ) {
            size = mobile
                ? size - 1
                : Math.max(writing ? 12 : 6, Math.floor(size * (writing ? 0.94 : 0.9)));
            node.style.fontSize = size + 'px';
        }
    }, [
        box.size,
        box.mobileSize,
        button,
        link?.to,
        box.link?.action,
        scale,
        box.width,
        box.height,
        box.text,
        box.font,
        box.bold,
        box.italic,
        borderStyle,
        borderWidth,
        writing,
        box.design,
    ]);

    return (
        <Tag
            {...navigation}
            data-own-click={box.link === null ? '' : undefined}
            {...(slide && {
                type: 'button',
                'data-slide-action': link.action,
                onClick: () => gallery.run(link.action),
                'aria-label': photo ? box.alt : box.text,
            })}
            {...(!box.part && design.attrs)}
            className={
                'canvas-box' +
                (picked ? ' is-picked' : '') +
                (linkedButton ? ' action-box' : '') +
                (photo ? ' photo-box' : '') +
                (box.part ? ' original-handle' : '')
            }
            data-mobile-target={
                !controls &&
                scale * canvasWidth <= 560 &&
                (button || box.link?.to || slide || box.rules?.length)
                    ? ''
                    : undefined
            }
            data-layer={box.layer}
            data-index={index}
            data-original={box.part}
            style={
                (box.part || outline) && !writing
                    ? {
                          left: style.left,
                          top: style.top,
                          width: style.width,
                          height: style.height,
                          transform: style.transform,
                      }
                    : style
            }
            onPointerDown={controls && ((e) => controls.begin(e, index, scale))}
            onDoubleClick={controls && (() => controls.edit(index))}
        >
            {(box.part || outline) && !writing ? null : fill ? (
                <span aria-hidden="true" style={{ height: '100%', borderRadius: 'inherit' }} />
            ) : photo ? (
                <img
                    src={photoUrl(currentPhoto.image)}
                    style={{
                        objectFit: fit,
                        borderRadius: 'inherit',
                        ...(box.design?.crop > 100 && {
                            clipPath: 'inset(' + (1 - 100 / box.design.crop) * 50 + '%)',
                        }),
                        objectPosition:
                            !box.layer && preset && fit === 'cover' ? 'right center' : 'center',
                        ...imageStyle(box.design),
                    }}
                    alt={currentPhoto.alt}
                    draggable={false}
                />
            ) : writing ? (
                <textarea
                    ref={label}
                    autoFocus
                    aria-label="상자 문구"
                    value={box.text}
                    maxLength={box.part ? 500 : button ? maxButtonLength : maxTextLength}
                    style={{ fontSize: box.size }}
                    onFocus={(e) => e.target.select()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onChange={(e) =>
                        controls.write(button ? e.target.value.replace(/\n/g, ' ') : e.target.value)
                    }
                    onBlur={controls.finish}
                    onKeyDown={(e) => {
                        if (
                            e.key === 'Escape' ||
                            (e.key === 'Enter' && (e.ctrlKey || e.metaKey || button))
                        ) {
                            if (!e.nativeEvent.isComposing) {
                                e.preventDefault();
                                e.target.blur();
                            }
                        }
                    }}
                />
            ) : (
                <span className="box-label" ref={label}>
                    {box.text}
                </span>
            )}
            {picked && !writing && controls.selected.length === 1 && (
                <>
                    <RotationHandle box={box} scale={scale} stageHeight={stageHeight} />
                    <ResizeHandles box={box} scale={scale} stageHeight={stageHeight} />
                </>
            )}
        </Tag>
    );
}

function ResizeHandles({ box, scale, stageHeight }) {
    return ['se', 'sw', 'ne', 'nw'].map((corner) => {
        const { dx, dy } = resizeHandle(box, corner, scale, stageHeight);
        return (
            <span
                key={corner}
                className="box-resize"
                data-corner={corner}
                title="크기 조절 · 영역을 넘는 부분은 잘립니다"
                onDoubleClick={(event) => event.stopPropagation()}
                style={{
                    transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${1 / scale})`,
                }}
            />
        );
    });
}

function RotationHandle({ box, scale, stageHeight }) {
    const { dx, dy, flip } = rotationHandle(box, scale, stageHeight);
    return (
        <span
            className="box-rotate"
            title="끌어서 회전 · Shift를 누르면 15°씩 회전"
            style={{
                transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${1 / scale}) rotate(${flip ? 180 : 0}deg)`,
            }}
            onDoubleClick={(event) => event.stopPropagation()}
            aria-hidden="true"
        >
            <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
            >
                <path d="M20 10a8 8 0 1 0-.6 6M20 5v5h-5" />
            </svg>
        </span>
    );
}
