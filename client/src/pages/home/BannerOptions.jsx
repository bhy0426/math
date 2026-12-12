import { useState } from 'react';
import {
    destinations,
    homeAnchors,
    maxSeconds,
    minSeconds,
} from '../../../../shared/home-sections.mjs';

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
                <h3>배너와 버튼 연결</h3>
                <BannerLinkFields item={item} update={update} />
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

function BannerLinkFields({ item, update }) {
    const [type, setType] = useState(() => {
        if (homeAnchors.some(({ to }) => to === item.to)) return 'section';
        return destinations.some(({ to }) => to === item.to) ? 'menu' : 'url';
    });
    const section = type === 'section';
    function linkHint() {
        if (type === 'url') return '외부 주소는 https://로 시작해야 합니다.';
        if (!section) return '배너 전체와 버튼이 같은 페이지로 연결됩니다.';
        if (['#courses', '#boards'].includes(item.to))
            return '비회원에게는 해당 위치에 로그인 안내가 보입니다.';
        return '현재 탭에서 선택한 위치로 스크롤합니다.';
    }
    function changeType(next) {
        setType(next);
        if (next === 'section') update({ to: homeAnchors[0].to, newTab: false });
        else update({ to: next === 'menu' ? destinations[0].to : '' });
    }
    return (
        <>
            <div className={type === 'url' ? 'banner-target custom-url' : 'banner-target'}>
                <label>
                    연결 유형
                    <select value={type} onChange={(e) => changeType(e.target.value)}>
                        <option value="menu">사이트 메뉴</option>
                        <option value="section">이 페이지 안에서 이동</option>
                        <option value="url">주소 직접 입력</option>
                    </select>
                </label>
                {type === 'url' ? (
                    <label className="link-address">
                        링크 주소
                        <input
                            value={item.to}
                            required
                            placeholder="https:// 또는 /courses/1"
                            onChange={(e) => update({ to: e.target.value.trim() })}
                        />
                    </label>
                ) : (
                    <label>
                        {section ? '이동할 위치' : '연결 메뉴'}
                        <select value={item.to} onChange={(e) => update({ to: e.target.value })}>
                            {(section ? homeAnchors : destinations).map(({ to, label }) => (
                                <option key={to} value={to}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                {!section && (
                    <label>
                        여는 방법
                        <select
                            value={item.newTab ? 'new' : 'same'}
                            onChange={(e) => update({ newTab: e.target.value === 'new' })}
                        >
                            <option value="same">현재 탭</option>
                            <option value="new">새 탭</option>
                        </select>
                    </label>
                )}
            </div>
            <small>{linkHint()}</small>
        </>
    );
}
