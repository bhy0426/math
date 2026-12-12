import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import textbooks from '../../assets/site/textbooks.webp';
import questions from '../../assets/site/questions.webp';

export const bannerImages = [
    { value: '', label: '수학 교재', src: textbooks },
    { value: 'qna', label: '질문 노트', src: questions },
];
const intervalMs = 7000;

export default function Banner({ banners, slide, setSlide, autoPlay, editing }) {
    const [paused, setPaused] = useState(
        () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );
    const [hovered, setHovered] = useState(false);
    const [failedImage, setFailedImage] = useState(null);
    const count = banners.length;
    const index = slide % count;
    const item = banners[index];
    const compact =
        item.title.length > 11 ||
        item.accent.length > 10 ||
        item.button.length > 9 ||
        item.text.length > 34 ||
        item.kicker.length > 16;
    const preset = bannerImages.find((image) => image.value === item.image);
    const image = preset?.src || item.image;
    const playing = count > 1 && autoPlay && !paused && !editing;

    function move(step) {
        setSlide((index + step + count) % count);
    }

    useEffect(() => {
        if (!playing || hovered) return;
        const timer = setTimeout(() => setSlide((index + 1) % count), intervalMs);
        return () => clearTimeout(timer);
    }, [count, index, playing, hovered, setSlide]);

    return (
        <section
            className="home-banner"
            aria-label="학원 소식"
            aria-roledescription="슬라이드 쇼"
            onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') setHovered(true);
            }}
            onPointerLeave={() => setHovered(false)}
            onKeyDown={(event) => {
                if (event.key === 'ArrowLeft') move(-1);
                if (event.key === 'ArrowRight') move(1);
            }}
        >
            <img
                key={image}
                src={image === failedImage ? textbooks : image}
                alt=""
                fetchPriority="high"
                onError={() => setFailedImage(image)}
            />
            {!preset && <div className="banner-shade" />}
            <div
                className={compact ? 'banner-copy wide-text' : 'banner-copy'}
                aria-live={playing ? 'off' : 'polite'}
            >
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
                <Link to={item.to} onFocus={() => setPaused(true)}>
                    {item.button}
                    <i aria-hidden="true" />
                </Link>
            </div>
            {count > 1 && !editing && (
                <div className="banner-controls">
                    <button aria-label="이전 배너" onClick={() => move(-1)}>
                        ‹
                    </button>
                    <span>
                        {index + 1} / {count}
                    </span>
                    <button aria-label="다음 배너" onClick={() => move(1)}>
                        ›
                    </button>
                    {autoPlay && (
                        <button
                            aria-label={paused ? '자동 넘김 시작' : '자동 넘김 정지'}
                            onClick={() => setPaused(!paused)}
                        >
                            {paused ? '▶' : 'Ⅱ'}
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}
