import { isRequired } from './conditions.mjs';
import { PhotoChoices } from './BackgroundObject';
import PhotoGroup from './PhotoGroup';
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
    steps,
    panel,
    mode,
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
            {panel === 'arrange' && index >= 0 && (
                <BoxOrder index={index} count={count} reorder={reorder} />
            )}
            {panel === 'format' && mode === 'base' && (
                <>
                    {' '}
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
                </>
            )}
            {panel === 'format' &&
                mode === 'base' &&
                box &&
                !box.part &&
                (box.kind === 'button' || box.link || box.rules?.length > 0) && (
                    <label className="gallery-tools">
                        모바일 터치 높이
                        <select
                            aria-label="모바일 터치 높이"
                            value={box.touchSize ?? 44}
                            onChange={(e) => change({ touchSize: Number(e.target.value) })}
                        >
                            {[44, 48, 52, 56, 64].map((n) => (
                                <option key={n} value={n}>
                                    {n}px
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            {panel === 'format' && mode === 'base' && image && !box.part && (
                <div className="gallery-tools">
                    <button
                        type="button"
                        aria-pressed={!!box.layer}
                        onClick={() => change({ layer: box.layer ? undefined : 'background' })}
                    >
                        {box.layer ? '일반 객체로 전환' : '배경으로 보내기'}
                    </button>
                    {box.layer && (
                        <button
                            type="button"
                            onClick={() =>
                                change({ x: 0, y: 0, width: 1180, height: 421, rotation: 0 })
                            }
                        >
                            영역에 맞추기
                        </button>
                    )}
                </div>
            )}
            {panel === 'format' &&
                mode === 'base' &&
                box &&
                !box.part &&
                (image && !fill ? (
                    <PhotoGroup
                        key={index}
                        box={box}
                        change={change}
                        setUploading={setUploading}
                        steps={steps}
                    />
                ) : (
                    !image && (
                        <label className="gallery-tools">
                            모바일 글자
                            <select
                                aria-label="모바일 글자 크기"
                                value={box.mobileSize ?? ''}
                                onChange={(e) =>
                                    change({ mobileSize: Number(e.target.value) || undefined })
                                }
                            >
                                <option value="">자동 맞춤</option>
                                {[10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40].map((n) => (
                                    <option key={n} value={n}>
                                        {n}px
                                    </option>
                                ))}
                            </select>
                        </label>
                    )
                ))}
            {panel === 'link' && box?.part && isRequired(box) && (
                <p className="tool-empty" role="status">
                    이 버튼은 원래 기능을 실행합니다.
                </p>
            )}
            {panel === 'link' && box && !(box.part && isRequired(box)) && (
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
                <>
                    {box?.layer && panel === 'replace' && <PhotoChoices choose={choose} />}
                    <BoxPhotoPicker
                        key={panel}
                        image={panel === 'replace' ? box.image : null}
                        onSelect={choose}
                        setUploading={setUploading}
                    />
                </>
            )}
        </>
    );
}
