import { surfaceColor } from '../canvas-editor/BackgroundObject';
import { useState } from 'react';
import { BoxPhotoPicker } from '../canvas-editor/ImagePicker';

// 영역 배경은 객체가 없어도 선택할 수 있다. 설정을 지우면 원래 반응형 배경을 다시 쓴다.
export default function RegionBackground({ value, onChange, setUploading, surface }) {
    const [picker, setPicker] = useState(false);
    const [initial] = useState(() => surfaceColor(surface));
    const hasDefaultPhoto = surface?.querySelector(
        "[data-page='courses'] .page-intro[data-default], [data-page='info'] .page-intro[data-default], .notice-invite",
    );
    const { color, image, fit = 'cover' } = value ?? {};
    const change = (patch) => onChange({ ...value, ...patch });
    return (
        <div className="region-paper-tools">
            <div className="paper-fields">
                <strong>영역 배경</strong>
                <label>
                    색상{' '}
                    <input
                        type="color"
                        aria-label="영역 배경색"
                        value={color && color !== 'transparent' ? color : initial}
                        onChange={(e) => change({ color: e.target.value })}
                    />
                </label>
                <button
                    type="button"
                    aria-pressed={color === 'transparent'}
                    onClick={() => change({ color: 'transparent' })}
                >
                    투명
                </button>
                <button type="button" aria-expanded={picker} onClick={() => setPicker(!picker)}>
                    {image ? '배경 사진 변경' : '배경 사진'}
                </button>
                {image && (
                    <>
                        <select
                            aria-label="배경 사진 맞춤"
                            value={fit}
                            onChange={(e) => change({ fit: e.target.value })}
                        >
                            <option value="cover">채우기</option>
                            <option value="contain">전체 보기</option>
                        </select>
                        {['x', 'y'].map((axis) => (
                            <label key={axis}>
                                {axis === 'x' ? '가로' : '세로'}
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    aria-label={
                                        '배경 사진 ' + (axis === 'x' ? '가로' : '세로') + ' 위치'
                                    }
                                    value={value[axis] ?? 50}
                                    onChange={(e) => change({ [axis]: e.target.valueAsNumber })}
                                />
                            </label>
                        ))}
                    </>
                )}
                {(image || (image === undefined && hasDefaultPhoto)) && (
                    <button
                        type="button"
                        onClick={() => {
                            onChange({ ...(color && { color }), image: null });
                            setPicker(false);
                        }}
                    >
                        배경 사진 제거
                    </button>
                )}
                <button
                    type="button"
                    disabled={!value}
                    onClick={() => {
                        onChange(null);
                        setPicker(false);
                    }}
                >
                    배경 초기화
                </button>
            </div>
            {picker && (
                <BoxPhotoPicker
                    image={image}
                    setUploading={setUploading}
                    onSelect={(photo) => {
                        change({ image: photo.image });
                        setPicker(false);
                    }}
                />
            )}
        </div>
    );
}
