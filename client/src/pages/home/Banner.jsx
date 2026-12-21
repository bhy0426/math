import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { defaultSeconds } from '../../../../shared/home-sections.mjs';
import CanvasView from '../../shared/canvas-editor/CanvasView';
import textbooks from '../../assets/site/textbooks.webp';
import questions from '../../assets/site/questions.webp';

export const bannerImages = [
    { value: '', label: '수학 교재', src: textbooks },
    { value: 'qna', label: '질문 노트', src: questions },
];

export function bannerPhoto(image) {
    return bannerImages.find((item) => item.value === image)?.src || image;
}

export default function Banner({
    banners,
    slide: previewIndex,
    setSlide: previewChange,
    autoPlay,
    editing,
    preview,
}) {
    const [current, change] = useState(0);
    const slide = previewIndex ?? current;
    const setSlide = previewChange ?? change;
    const [paused, setPaused] = useState(
        () => !preview && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
    const [hovered, setHovered] = useState(false);
    const count = banners.length;
    const index = slide % count;
    const item = banners[index];
    const controls = count > 1 && (!editing || preview);
    const automatic = controls && autoPlay && item.autoAdvance !== false;
    const playing = automatic && !paused && !hovered;
    const seconds = item.seconds ?? defaultSeconds;

    function move(step) {
        setSlide((index + step + count) % count);
    }

    useEffect(() => {
        if (!playing) return;
        const timer = setTimeout(() => setSlide((index + 1) % count), seconds * 1000);
        return () => clearTimeout(timer);
    }, [count, index, seconds, playing, setSlide]);

    return (
        <section
            className="banner-carousel"
            aria-label="학원 소식"
            aria-roledescription="슬라이드 쇼"
            onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') setHovered(true);
            }}
            onPointerLeave={() => setHovered(false)}
            onKeyDown={(event) => {
                if (!controls) return;
                if (event.key === 'ArrowLeft') move(-1);
                if (event.key === 'ArrowRight') move(1);
            }}
        >
            <div
                className={item.boxes ? 'home-banner free-banner' : 'home-banner'}
                aria-live={playing ? 'off' : 'polite'}
            >
                <BannerContent item={item} editing={editing} pause={() => setPaused(true)} />
                {controls && (
                    <>
                        <button
                            className="banner-arrow previous"
                            aria-label="이전 배너"
                            onClick={() => move(-1)}
                        />
                        <button
                            className="banner-arrow next"
                            aria-label="다음 배너"
                            onClick={() => move(1)}
                        />
                    </>
                )}
            </div>
            {count > 1 && (
                <div
                    className="banner-controls"
                    style={controls ? undefined : { visibility: 'hidden' }}
                >
                    {banners.map((_, i) => (
                        <button
                            key={i}
                            className="banner-dot"
                            aria-label={i + 1 + '번 배너 보기'}
                            aria-current={i === index}
                            onClick={() => setSlide(i)}
                        />
                    ))}
                    {autoPlay && item.autoAdvance !== false && (
                        <button
                            className="banner-toggle"
                            aria-label={paused ? '자동 넘김 시작' : '자동 넘김 정지'}
                            onClick={() => setPaused(!paused)}
                        >
                            <i className={paused ? 'play' : 'pause'} />
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}

// 편집 중인 주소는 저장 전까지 실제 링크에 넣지 않는다.
export function BannerContent({ item, editing, pause, children }) {
    const [failedImage, setFailedImage] = useState(null);
    const image = bannerPhoto(item.image);
    const compact =
        item.title.length > 11 ||
        item.accent.length > 10 ||
        item.button.length > 9 ||
        item.text.length > 34 ||
        item.kicker.length > 16;
    // 상자별 링크가 있을 때는 배경과 상자를 형제로 배치한다. 링크 안에 다른 링크를 만들지 않는다.
    const layered = !editing && item.boxes?.some((box) => box.link !== undefined);
    const content = (
        <>
            <img
                key={image}
                src={image === failedImage ? textbooks : image}
                alt=""
                fetchPriority="high"
                onError={() => setFailedImage(image)}
            />
            {item.image.startsWith('/') && <div className="banner-shade" />}
            {children ||
                (item.boxes ? (
                    !layered && (
                        <CanvasView boxes={item.boxes} defaultTarget={item.to} preview={editing} />
                    )
                ) : (
                    <div className={compact ? 'banner-copy wide-text' : 'banner-copy'}>
                        {item.kicker && <span>{item.kicker}</span>}
                        <h1>
                            {item.title}
                            {item.accent && (
                                <>
                                    <br />
                                    <strong>{item.accent}</strong>
                                </>
                            )}
                        </h1>
                        {item.text && <p>{item.text}</p>}
                        <span className="banner-button">
                            {item.button}
                            {item.to && <i aria-hidden="true" />}
                        </span>
                    </div>
                ))}
        </>
    );

    const background =
        editing || !item.to ? (
            <div className="banner-link">{content}</div>
        ) : (
            <Link
                className="banner-link"
                to={item.to}
                target={item.newTab ? '_blank' : undefined}
                rel={item.newTab ? 'noopener noreferrer' : undefined}
                aria-label={
                    (item.boxes?.some((b) => b.kind === 'button' && b.link !== undefined)
                        ? item.title
                        : item.button) + (item.newTab ? ' (새 탭)' : '')
                }
                onFocus={pause}
            >
                {content}
            </Link>
        );
    return (
        <>
            {background}
            {layered && <CanvasView boxes={item.boxes} background={item} pause={pause} />}
        </>
    );
}
