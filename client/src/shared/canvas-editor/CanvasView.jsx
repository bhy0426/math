import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
const photos = {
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

const fonts = {
    sans: 'inherit',
    serif: 'Batang, "Noto Serif KR", serif',
    mono: 'Consolas, "Courier New", monospace',
};

// 부모가 높이까지 정하면 안에 들어 있는 배너·문서·상자도 같은 기준으로 맞춘다.
export const CanvasFit = createContext('width');
export const CanvasPagePath = createContext('/');

// 공통 작업 영역의 좌표계를 그대로 축소해서 편집과 공개 화면의 줄바꿈·위치를 일치시킨다.
export default function CanvasView({
    boxes,
    controls,
    preview = false,
    compact = false,
    background,
    pause,
    defaultTarget = background?.to,
}) {
    const frame = useRef(null);
    const [scale, setScale] = useState(1);
    const constrained = useContext(CanvasFit) === 'contain' && !controls && !compact;
    useLayoutEffect(() => {
        const element = frame.current;
        const fit = () => {
            if (!element.clientWidth) return;
            const widthScale = element.clientWidth / canvasWidth;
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
    }, [constrained]);
    // 목록 제목과 바로가기는 상자 아래의 빈 공간을 접어 원래 목록과 다음 영역을 가리지 않는다.
    const height = compact
        ? Math.min(
              canvasHeight,
              Math.max(48, ...boxes.map(boxBounds).map((b) => Math.ceil(b.y + b.height) + 8)),
          )
        : canvasHeight;
    const guides = controls?.guides;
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
                    height: canvasHeight,
                    transform: 'scale(' + scale + ')',
                }}
                onPointerDown={controls?.clear}
            >
                {boxes.map((box, i) => (
                    <CanvasBox
                        key={i}
                        index={i}
                        box={box}
                        controls={controls}
                        scale={scale}
                        link={
                            controls || preview
                                ? null
                                : box.link === undefined
                                  ? background
                                  : box.link
                        }
                        pause={pause}
                        defaultTarget={defaultTarget}
                    />
                ))}
                {guides?.x != null && <i className="guide-vertical" style={{ left: guides.x }} />}
                {guides?.y != null && <i className="guide-horizontal" style={{ top: guides.y }} />}
            </div>
        </div>
    );
}

function CanvasBox({ box, index, controls, scale, link, pause, defaultTarget }) {
    const label = useRef(null);
    const picked = controls?.selected.includes(index);
    const writing = controls?.writing === index;
    const button = box.kind === 'button';
    const photo = box.kind === 'image';
    const preset = photo && isPresetImage(box.image);
    const fit = photo && imageFit(box);
    const fill = photo && panelColor(box.image);
    const inherited = box.link === undefined;
    const linkedButton = button && (inherited ? defaultTarget : box.link?.to);
    const Tag = link?.to ? Link : 'div';
    const navigation = link?.to && {
        to: canvasTarget(link.to),
        target: link.newTab ? '_blank' : undefined,
        rel: link.newTab ? 'noopener noreferrer' : undefined,
        onFocus: pause,
        tabIndex: inherited ? -1 : undefined,
        'aria-label': (photo ? box.alt : box.text) + (link.newTab ? ' (새 탭)' : ''),
    };
    const { rotation, borderStyle, borderColor, borderWidth, fillOpacity } = {
        ...appearanceDefaults,
        ...box,
    };
    const alpha = Math.round((fillOpacity * 255) / 100)
        .toString(16)
        .padStart(2, '0');
    const style = {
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
            !box.highlight || box.highlight === 'transparent'
                ? 'transparent'
                : box.highlight + alpha,
    };

    // 지정한 크기로 들어가지 않는 긴 문구는 상자 안에 맞춰 표시한다.
    useLayoutEffect(() => {
        const node = label.current;
        if (!node) return;
        let size = box.size;
        node.style.fontSize = size + 'px';
        while (
            size > 6 &&
            (node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight)
        ) {
            size = Math.max(6, Math.floor(size * 0.9));
            node.style.fontSize = size + 'px';
        }
    }, [
        box.size,
        box.width,
        box.height,
        box.text,
        box.font,
        box.bold,
        box.italic,
        borderStyle,
        borderWidth,
        writing,
    ]);

    return (
        <Tag
            {...navigation}
            className={
                'canvas-box' +
                (picked ? ' is-picked' : '') +
                (linkedButton ? ' action-box' : '') +
                (photo ? ' photo-box' : '')
            }
            data-index={index}
            style={style}
            onPointerDown={controls && ((e) => controls.begin(e, index, scale))}
            onDoubleClick={controls && (() => controls.edit(index))}
        >
            {fill ? (
                <span aria-hidden="true" style={{ height: '100%', backgroundColor: fill }} />
            ) : photo ? (
                <img
                    src={preset ? photos[box.image] : box.image}
                    style={{
                        objectFit: fit,
                        objectPosition: preset && fit === 'cover' ? 'right center' : 'center',
                    }}
                    alt={box.alt}
                    draggable={false}
                />
            ) : writing ? (
                <textarea
                    autoFocus
                    aria-label="상자 문구"
                    value={box.text}
                    maxLength={button ? maxButtonLength : maxTextLength}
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
                    <RotationHandle box={box} scale={scale} />
                    <ResizeHandles box={box} scale={scale} />
                </>
            )}
        </Tag>
    );
}

function ResizeHandles({ box, scale }) {
    return ['se', 'sw', 'ne', 'nw'].map((corner) => {
        const { dx, dy } = resizeHandle(box, corner, scale);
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

function RotationHandle({ box, scale }) {
    const { dx, dy, flip } = rotationHandle(box, scale);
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
