import { PhotoChoices } from './BackgroundObject';
import { useState } from 'react';
import { BoxPhotoPicker } from './ImagePicker';
import { photoUrl } from './CanvasView';

export default function PhotoGroup({ box, change, setUploading, steps }) {
    const [open, setOpen] = useState(false);
    const slides = box.slides ?? [];
    function update(next) {
        change({ slides: next.length ? next : undefined });
        setOpen(false);
    }
    return (
        <details className="gallery-tools">
            <summary>사진 묶음 · {slides.length + 1}장</summary>
            <div className="gallery-tools">
                <img src={photoUrl(box.image)} alt={box.alt} />
                {slides.map((slide, i) => (
                    <div className="gallery-thumb" key={i}>
                        <img src={photoUrl(slide.image)} alt={slide.alt} />
                        <button
                            type="button"
                            aria-label={i + 2 + '번 사진 제거'}
                            onClick={() => update(slides.filter((_, j) => j !== i))}
                        >
                            삭제
                        </button>
                    </div>
                ))}
                <button
                    type="button"
                    disabled={slides.length >= 11}
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                >
                    묶음에 사진 추가
                </button>
                {!!slides.length && steps}
            </div>
            {open && (
                <>
                    <PhotoChoices choose={(photo) => update([...slides, photo])} />
                    <BoxPhotoPicker
                        setUploading={setUploading}
                        onSelect={(photo) => update([...slides, photo])}
                    />
                </>
            )}
        </details>
    );
}
