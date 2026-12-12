import { useState } from 'react';
import { maxBoxes, maxAltLength } from '../../../../shared/banner-layout.mjs';
import { uploadPageMedia } from '../page-editor/media';
import ImagePicker from './ImagePicker';
import LinkFields from './LinkFields';

function BoxOrder({ index, count, reorder }) {
    const last = count - 1;
    const buttons = [
        ['맨 앞으로 보내기', '맨 앞', last],
        ['앞으로 한 칸', '앞으로', index + 1],
        ['뒤로 한 칸', '뒤로', index - 1],
        ['맨 뒤로 보내기', '맨 뒤', 0],
    ];
    return (
        <fieldset disabled={index < 0} className="box-order" aria-label="겹침 순서">
            <b>순서</b>
            {buttons.map(([label, text, target]) => (
                <button
                    type="button"
                    key={label}
                    aria-label={label}
                    title={label}
                    disabled={index === target || target < 0 || target > last}
                    onClick={() => reorder(target)}
                >
                    {text}
                </button>
            ))}
        </fieldset>
    );
}

export default function BoxTools({
    box,
    index,
    count,
    reorder,
    setLink,
    add,
    change,
    setUploading,
    allowInherit,
}) {
    const [panel, setPanel] = useState('');
    const [message, setMessage] = useState('');
    const image = box?.kind === 'image';
    const full = count >= maxBoxes;
    function toggle(next) {
        setMessage('');
        setPanel(panel === next ? '' : next);
    }
    function choose(url, description) {
        const alt =
            (description || '')
                .replace(/[<>\x00-\x1f]/g, ' ')
                .trim()
                .slice(0, maxAltLength) || '사진';
        if (panel === 'replace') change({ image: url, alt });
        else add({ image: url, alt });
        setPanel('');
        setMessage('');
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
        <>
            <div className="box-actions">
                <button
                    type="button"
                    aria-label="사진 상자 추가"
                    disabled={full}
                    aria-pressed={panel === 'add'}
                    onClick={() => toggle('add')}
                >
                    ＋ 사진 상자
                </button>
                <button
                    type="button"
                    aria-label="상자 링크"
                    disabled={!box}
                    aria-pressed={panel === 'link'}
                    onClick={() => toggle('link')}
                >
                    상자 링크
                </button>
            </div>
            <BoxOrder index={index} count={count} reorder={reorder} />
            {image && (
                <div className="photo-description">
                    <label>
                        사진 설명
                        <input
                            aria-label="사진 설명"
                            maxLength={maxAltLength}
                            value={box.alt}
                            onChange={(event) => change({ alt: event.target.value })}
                        />
                    </label>
                    <button
                        type="button"
                        aria-pressed={panel === 'replace'}
                        onClick={() => toggle('replace')}
                    >
                        상자 사진 교체
                    </button>
                </div>
            )}
            {panel === 'link' && box && (
                <div className="box-link-panel">
                    <LinkFields
                        key={index}
                        forBox
                        allowInherit={allowInherit}
                        item={box.link}
                        update={setLink}
                    />
                </div>
            )}
            {((panel === 'add' && !full) || (panel === 'replace' && image)) && (
                <div className="box-photo-panel">
                    <ImagePicker
                        image={panel === 'replace' ? box.image : null}
                        onSelect={choose}
                        upload={upload}
                    />
                    {message && <p role="status">{message}</p>}
                </div>
            )}
        </>
    );
}
