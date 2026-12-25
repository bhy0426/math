import { useEffect, useRef, useState } from 'react';
import { Button } from '@wordpress/components';
import { uploadPageMedia } from '../page-media';

// 미리보기와 실제 업로드에 같은 좌표와 회전을 적용한다. 원본은 수정하지 않는다.
function draw(canvas, image, edges, rotation, maxSize = Infinity) {
    const width = image.naturalWidth - edges.left - edges.right;
    const height = image.naturalHeight - edges.top - edges.bottom;
    const rotated = rotation % 180 !== 0;
    const outputWidth = rotated ? height : width;
    const outputHeight = rotated ? width : height;
    const scale = Math.min(1, maxSize / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(outputWidth * scale));
    canvas.height = Math.max(1, Math.round(outputHeight * scale));
    const context = canvas.getContext('2d');
    context.translate(canvas.width / 2, canvas.height / 2);
    context.scale(canvas.width / outputWidth, canvas.height / outputHeight);
    context.rotate((rotation * Math.PI) / 180);
    context.drawImage(
        image,
        edges.left,
        edges.top,
        width,
        height,
        -width / 2,
        -height / 2,
        width,
        height,
    );
}

export default function ImageCrop({ photo, onSelect, onBack }) {
    const [image, setImage] = useState(null);
    const [edges, setEdges] = useState({ left: 0, right: 0, top: 0, bottom: 0 });
    const [rotation, setRotation] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const preview = useRef(null);
    const active = useRef(false);
    useEffect(() => {
        active.current = true;
        const source = new Image();
        source.onload = () => setImage(source);
        source.onerror = () => setError('원본 사진을 열 수 없습니다.');
        source.src = photo.url;
        return () => {
            active.current = false;
            source.onload = null;
            source.onerror = null;
        };
    }, [photo.url]);
    useEffect(() => {
        if (image) draw(preview.current, image, edges, rotation, 500);
    }, [image, edges, rotation]);

    async function save() {
        setBusy(true);
        setError('');
        try {
            const canvas = document.createElement('canvas');
            draw(canvas, image, edges, rotation);
            const mime = photo.mime === 'image/gif' ? 'image/png' : photo.mime;
            const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.92));
            if (!blob) throw new Error('편집한 사진을 만들지 못했습니다.');
            const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type.split('/')[1];
            const file = new File([blob], (photo.title || '사진') + '-편집.' + extension, {
                type: blob.type,
            });
            const result = await uploadPageMedia(file, { alt: photo.alt, caption: photo.caption });
            if (active.current) onSelect(result);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }
    function margin(key, label, limit) {
        return (
            <label key={key}>
                {label}
                <input
                    type="number"
                    min="0"
                    max={limit}
                    value={edges[key]}
                    disabled={busy}
                    onChange={(e) => {
                        const value = Math.trunc(Number(e.target.value));
                        if (Number.isFinite(value))
                            setEdges({ ...edges, [key]: Math.max(0, Math.min(value, limit)) });
                    }}
                />
            </label>
        );
    }
    return (
        <div className="page-image-crop">
            {image ? (
                <>
                    <canvas ref={preview} aria-label="편집한 사진 미리보기" />
                    <fieldset>
                        <legend>잘라낼 가장자리 (픽셀)</legend>
                        {margin('left', '왼쪽', image.naturalWidth - edges.right - 1)}
                        {margin('right', '오른쪽', image.naturalWidth - edges.left - 1)}
                        {margin('top', '위', image.naturalHeight - edges.bottom - 1)}
                        {margin('bottom', '아래', image.naturalHeight - edges.top - 1)}
                    </fieldset>
                    <Button disabled={busy} onClick={() => setRotation((rotation + 90) % 360)}>
                        오른쪽으로 90° 회전
                    </Button>
                    {photo.mime === 'image/gif' && (
                        <p>편집한 GIF 사본은 정지 이미지로 저장됩니다.</p>
                    )}
                </>
            ) : (
                !error && <p>사진을 불러오는 중…</p>
            )}
            {error && <p role="alert">{error}</p>}
            <Button disabled={busy} onClick={onBack}>
                보관함으로
            </Button>
            <Button
                variant="primary"
                disabled={busy || !image || (!rotation && !Object.values(edges).some(Boolean))}
                onClick={save}
            >
                {busy ? '저장 중…' : '사본으로 저장하고 선택'}
            </Button>
        </div>
    );
}
