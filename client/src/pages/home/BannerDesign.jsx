import { setOption } from '../../../../shared/site-design.mjs';
import { ColorField, RangeField, PaintFields } from '../../shared/DesignFields';
import { bannerColors } from './banner-design.mjs';

export default function BannerDesign({ item, onChange }) {
    const design = item.design ?? {};
    const change = (key, value) => onChange(setOption(design, key, value));
    const defaults = bannerColors({ ...item, design: undefined });
    return (
        <div className="design-fields">
            <details>
                <summary>이 배너의 디자인</summary>
                <div className="design-grid">
                    <label>
                        전환 효과
                        <select
                            value={design.transition ?? ''}
                            onChange={(e) => change('transition', e.target.value || undefined)}
                        >
                            <option value="">기본 사진 전환</option>
                            <option value="none">없음</option>
                            <option value="fade">서서히 나타내기</option>
                            <option value="slide">밀어넣기</option>
                            <option value="zoom">확대</option>
                        </select>
                    </label>
                    <RangeField
                        label="전환 시간"
                        min={100}
                        max={2000}
                        step={50}
                        unit="ms"
                        fallback={450}
                        value={design.duration}
                        disabled={design.transition === 'none'}
                        onChange={(v) => change('duration', v)}
                    />
                    <label>
                        순서 표시
                        <select
                            value={design.indicator ?? 'dot'}
                            onChange={(e) =>
                                change(
                                    'indicator',
                                    e.target.value === 'dot' ? undefined : e.target.value,
                                )
                            }
                        >
                            <option value="dot">점</option>
                            <option value="bar">막대</option>
                            <option value="number">숫자</option>
                        </select>
                    </label>
                    <ColorField
                        label="표시 색"
                        fallback="#d1cdc7"
                        value={design.indicatorColor}
                        onChange={(v) => change('indicatorColor', v)}
                    />
                    <ColorField
                        label="현재 순서"
                        fallback="#c33b0f"
                        value={design.activeColor}
                        onChange={(v) => change('activeColor', v)}
                    />
                </div>
                <small>두 장 이상일 때 전환과 순서 표시를 미리 볼 수 있습니다.</small>
                {item.boxes ? (
                    <small>버튼의 색상은 배너에서 버튼 상자를 선택해 조정하세요.</small>
                ) : (
                    <>
                        <h4>기본 바로가기 버튼</h4>
                        <div className="design-grid">
                            {['normal', 'hover'].map((state) => (
                                <PaintFields
                                    key={state}
                                    label={state === 'normal' ? '기본' : '올림'}
                                    {...defaults[state]}
                                    value={design.cta?.[state]}
                                    onChange={(v) => change('cta', setOption(design.cta, state, v))}
                                />
                            ))}
                        </div>
                    </>
                )}
                <button type="button" disabled={!item.design} onClick={() => onChange(undefined)}>
                    이 배너 디자인 초기화
                </button>
            </details>
        </div>
    );
}
