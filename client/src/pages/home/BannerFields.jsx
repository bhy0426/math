import { useEffect, useState } from 'react';
import { destinations, maxBanners, textLimits } from '../../../../shared/home-sections.mjs';
import { listPageImages, uploadPageMedia } from '../../shared/page-editor/media';
import { bannerImages } from './Banner';

const fields = [
    ['kicker', '상단 문구'],
    ['title', '제목'],
    ['accent', '강조 문구'],
    ['text', '설명'],
    ['button', '버튼 문구'],
];

export default function BannerFields({ sections, onChange, slide, setSlide, setUploading }) {
    const { banners, autoPlay } = sections;
    const item = banners[slide];
    const count = banners.length;

    function update(patch) {
        onChange({
            ...sections,
            banners: banners.map((entry, i) => (i === slide ? { ...entry, ...patch } : entry)),
        });
    }
    function arrange(next, index) {
        onChange({ ...sections, banners: next });
        setSlide(index);
    }
    function move(step) {
        const next = banners.slice();
        next.splice(slide, 1);
        next.splice(slide + step, 0, item);
        arrange(next, slide + step);
    }
    function remove() {
        if (window.confirm('이 배너를 목록에서 뺄까요? 저장 전에는 취소할 수 있습니다.'))
            arrange(
                banners.filter((_, i) => i !== slide),
                Math.min(slide, count - 2),
            );
    }

    return (
        <>
            <div className="banner-order">
                {banners.map((_, i) => (
                    <button
                        type="button"
                        key={i}
                        aria-pressed={slide === i}
                        onClick={() => setSlide(i)}
                    >
                        {i + 1}번
                    </button>
                ))}
                <button
                    type="button"
                    disabled={count >= maxBanners}
                    onClick={() =>
                        arrange(
                            [
                                ...banners,
                                { ...item, title: '새 배너', accent: '', text: '', kicker: '' },
                            ],
                            count,
                        )
                    }
                >
                    배너 추가
                </button>
                <button type="button" disabled={slide === 0} onClick={() => move(-1)}>
                    앞으로
                </button>
                <button type="button" disabled={slide === count - 1} onClick={() => move(1)}>
                    뒤로
                </button>
                <button type="button" disabled={count === 1} onClick={remove}>
                    배너 삭제
                </button>
                <label>
                    <input
                        type="checkbox"
                        checked={autoPlay}
                        onChange={(e) => onChange({ ...sections, autoPlay: e.target.checked })}
                    />{' '}
                    자동 넘김
                </label>
            </div>
            <div className="banner-fields">
                {fields.map(([key, label]) => (
                    <label key={key}>
                        {label}
                        <input
                            required={key === 'title' || key === 'button'}
                            value={item[key]}
                            maxLength={textLimits[key]}
                            onChange={(e) => update({ [key]: e.target.value })}
                        />
                    </label>
                ))}
                <label>
                    버튼 연결
                    <select value={item.to} onChange={(e) => update({ to: e.target.value })}>
                        {destinations.map(({ to, label }) => (
                            <option key={to} value={to}>
                                {label}
                            </option>
                        ))}
                    </select>
                </label>
            </div>
            <BannerImage
                image={item.image}
                onSelect={(image) => update({ image })}
                setUploading={setUploading}
            />
        </>
    );
}

function BannerImage({ image, onSelect, setUploading }) {
    const [page, setPage] = useState(0);
    const [library, setLibrary] = useState(null);
    const [message, setMessage] = useState('');
    useEffect(() => {
        if (!page) return;
        const request = new AbortController();
        setLibrary(null);
        setMessage('사진을 불러오는 중…');
        listPageImages(page, request.signal)
            .then((data) => {
                if (request.signal.aborted) return;
                setLibrary(data);
                setMessage(data.images.length ? '' : '보관된 사진이 없습니다.');
            })
            .catch((error) => {
                if (!request.signal.aborted) setMessage(error.message);
            });
        return () => request.abort();
    }, [page]);

    async function upload(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setPage(0);
        setUploading(true);
        setMessage('사진을 올리는 중…');
        try {
            const result = await uploadPageMedia(file);
            onSelect(result.url);
            setMessage('사진을 보관함에 올렸습니다. 배너를 저장하면 공개됩니다.');
        } catch (error) {
            setMessage(error.message);
        } finally {
            setUploading(false);
        }
    }
    return (
        <>
            <div className="banner-order">
                <b>배경 사진</b>
                {bannerImages.map(({ value, label }) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={image === value}
                        onClick={() => onSelect(value)}
                    >
                        {label}
                    </button>
                ))}
                <button
                    type="button"
                    aria-expanded={Boolean(page)}
                    onClick={() => {
                        setMessage('');
                        setPage(page ? 0 : 1);
                    }}
                >
                    사진 보관함
                </button>
                <label className="upload-option">
                    사진 업로드
                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={upload}
                    />
                </label>
                <small>가로형 권장 · 1180 × 421 비율 · 최대 10MB</small>
            </div>
            {message && <p role="status">{message}</p>}
            {page > 0 && library && (
                <div className="banner-library">
                    <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
                        이전
                    </button>
                    {library.images.map((photo) => (
                        <button
                            type="button"
                            key={photo.id}
                            aria-pressed={photo.url === image}
                            onClick={() => {
                                onSelect(photo.url);
                                setPage(0);
                            }}
                        >
                            <img
                                src={photo.sizes?.thumbnail?.url || photo.url}
                                alt={photo.alt || photo.title || '보관 사진'}
                            />
                        </button>
                    ))}
                    <button
                        type="button"
                        disabled={!library.hasNext}
                        onClick={() => setPage(page + 1)}
                    >
                        다음
                    </button>
                </div>
            )}
        </>
    );
}
