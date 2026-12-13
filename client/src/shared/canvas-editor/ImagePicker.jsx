import { useEffect, useState } from 'react';
import { listPageImages, uploadPageMedia } from '../page-editor/media';
import { maxAltLength } from '../../../../shared/banner-layout.mjs';

// 사진 상자와 사진 프레임에서 동일한 업로드·보관함·대체 문구 규칙을 쓴다.
export function BoxPhotoPicker({ image, onSelect, setUploading }) {
    const [message, setMessage] = useState('');
    function choose(url, description) {
        const alt =
            (description || '')
                .replace(/[<>\x00-\x1f]/g, ' ')
                .trim()
                .slice(0, maxAltLength) || '사진';
        onSelect({ image: url, alt });
    }
    async function upload(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        setUploading(true);
        setMessage('사진을 올리는 중…');
        try {
            const { url } = await uploadPageMedia(file);
            choose(url, file.name.replace(/\.[^.]+$/, ''));
        } catch (error) {
            setMessage(error.message);
        } finally {
            setUploading(false);
        }
    }
    return (
        <div className="box-photo-panel">
            <ImagePicker image={image} onSelect={choose} upload={upload} />
            {message && <p role="status">{message}</p>}
        </div>
    );
}

export function UploadButton({ multiple = false, upload, label }) {
    return (
        <label className="upload-option">
            {label || (multiple ? '여러 사진 추가' : '사진 교체')}
            <input
                type="file"
                multiple={multiple}
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={upload}
            />
        </label>
    );
}

export default function ImagePicker({ image, onSelect, upload, presets }) {
    const forBox = !presets;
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

    return (
        <>
            <div className="image-picker">
                <b>{forBox ? '상자에 넣을 사진' : '배경 사진'}</b>
                {presets?.map(({ value, label }) => (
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
                    {forBox ? '상자 사진 보관함' : '사진 보관함'}
                </button>
                <UploadButton upload={upload} label={forBox ? '컴퓨터에서 선택' : undefined} />
                <small>
                    {forBox ? '원본 비율 유지' : '가로형 권장 · 1180 × 421 비율'} · 최대 10MB
                </small>
            </div>
            {message && <p role="status">{message}</p>}
            {page > 0 && library && (
                <div className="image-library">
                    <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
                        이전
                    </button>
                    {library.images.map((photo) => (
                        <button
                            type="button"
                            key={photo.id}
                            aria-pressed={photo.url === image}
                            onClick={() => {
                                onSelect(photo.url, photo.alt || photo.title);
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
