import { panelColor, imageFit, maxAltLength, maxBoxes } from '../../../../shared/banner-layout.mjs';
import { BoxPhotoPicker } from './ImagePicker';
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
    panel,
    setPanel,
}) {
    const image = box?.kind === 'image';
    const fill = image && panelColor(box.image);
    const full = count >= maxBoxes;
    function toggle(next) {
        setPanel(panel === next ? '' : next);
    }
    function choose(photo) {
        if (panel === 'replace') change({ ...photo, fit: imageFit(box) });
        else add(photo);
        setPanel('');
    }
    return (
        <>
            <div className="box-actions">
                <button
                    type="button"
                    aria-expanded={panel === 'frames'}
                    onClick={() => toggle('frames')}
                >
                    <svg
                        aria-hidden="true"
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                    >
                        <rect x="1.5" y="2.5" width="13" height="11" />
                        <path d="M7 3v10 M7 8h7" />
                    </svg>
                    프레임
                    <span aria-hidden="true">{panel === 'frames' ? '▴' : '▾'}</span>
                </button>
                <button type="button" onClick={() => setPanel('library')}>
                    프레임 보관함
                </button>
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
            {fill ? (
                <div className="photo-description">
                    <label>
                        도형 색상
                        <input
                            type="color"
                            value={fill}
                            onChange={(e) => change({ image: 'solid:' + e.target.value })}
                        />
                    </label>
                    <button
                        type="button"
                        aria-pressed={panel === 'replace'}
                        onClick={() => toggle('replace')}
                    >
                        사진으로 교체
                    </button>
                </div>
            ) : (
                image && (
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
                            aria-pressed={imageFit(box) === 'contain'}
                            onClick={() => change({ fit: 'contain' })}
                        >
                            전체 보기
                        </button>
                        <button
                            type="button"
                            title="비율을 유지하며 상자를 채웁니다. 가장자리가 잘릴 수 있습니다."
                            aria-pressed={imageFit(box) === 'cover'}
                            onClick={() => change({ fit: 'cover' })}
                        >
                            채우기
                        </button>
                        <button
                            type="button"
                            aria-pressed={panel === 'replace'}
                            onClick={() => toggle('replace')}
                        >
                            상자 사진 교체
                        </button>
                    </div>
                )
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
                <BoxPhotoPicker
                    key={panel}
                    image={panel === 'replace' ? box.image : null}
                    onSelect={choose}
                    setUploading={setUploading}
                />
            )}
        </>
    );
}
