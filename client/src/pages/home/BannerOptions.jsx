import { maxSeconds, minSeconds } from '../../../../shared/home-sections.mjs';
import LinkFields from '../../shared/canvas-editor/LinkFields';

export default function BannerOptions({ item, update, autoPlay, count }) {
    function timingHint() {
        if (!autoPlay) return '전체 자동 넘김을 켜면 배너별 설정이 적용됩니다.';
        if (count === 1) return '두 장 이상일 때 자동으로 넘어갑니다.';
        if (!item.autoAdvance) return '방문자가 화살표나 점을 누르면 원하는 배너로 이동합니다.';
        return minSeconds + '~' + maxSeconds + '초 사이의 정수를 입력하세요.';
    }
    return (
        <div className="banner-settings">
            <div>
                <h3>배너 기본 링크</h3>
                <LinkFields item={item} update={update} />
            </div>
            <div>
                <h3>배너 전환</h3>
                <div className="banner-timing">
                    <label>
                        전환 방식
                        <select
                            value={item.autoAdvance ? 'auto' : 'manual'}
                            disabled={!autoPlay}
                            onChange={(e) => update({ autoAdvance: e.target.value === 'auto' })}
                        >
                            <option value="auto">시간이 지나면 넘김</option>
                            <option value="manual">이 배너에서 멈춤</option>
                        </select>
                    </label>
                    <label>
                        표시 시간(초)
                        <input
                            type="number"
                            required
                            min={minSeconds}
                            max={maxSeconds}
                            step="1"
                            value={item.seconds}
                            disabled={!autoPlay || !item.autoAdvance}
                            onChange={(e) =>
                                update({
                                    seconds: e.target.value === '' ? '' : Number(e.target.value),
                                })
                            }
                        />
                    </label>
                </div>
                <small>{timingHint()}</small>
            </div>
        </div>
    );
}
