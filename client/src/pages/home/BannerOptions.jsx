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
                <h3>배너 기본 링크</h3>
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

export function BannerLinkFields({ item, update, forBox = false }) {
    const prefix = forBox ? '상자 ' : '';
    const to = item?.to;
    // 주소를 직접 입력하는 도중 /courses 다음에 강좌 번호를 쓸 수 있도록 입력 방식을 유지한다.
    const [direct, setDirect] = useState(false);
    function currentType() {
        if (forBox && item === undefined) return 'inherit';
        if (!item || to === null) return 'none';
        if (homeAnchors.some((entry) => entry.to === to)) return 'section';
        if (!direct && destinations.some((entry) => entry.to === to)) return 'menu';
        return 'url';
    }
    const type = currentType();
    const section = type === 'section';
    const active = type !== 'inherit' && type !== 'none';
    function linkHint() {
        if (type === 'inherit') return '배너 기본 링크 설정을 그대로 따릅니다.';
        if (type === 'none')
            return forBox
                ? '이 상자를 눌러도 이동하지 않습니다.'
                : '링크를 따로 지정한 상자만 이동합니다.';
        if (type === 'url') return '외부 주소는 https://로 시작해야 합니다.';
        if (!section)
            return forBox
                ? '이 상자에만 적용됩니다.'
                : '배경과 기본 설정을 따르는 상자에 적용됩니다.';
        if (['#courses', '#boards'].includes(to))
            return '비회원에게는 해당 위치에 로그인 안내가 보입니다.';
        return '현재 탭에서 선택한 위치로 스크롤합니다.';
    }
    function changeType(next) {
        setDirect(next === 'url');
        if (next === 'inherit') return update(undefined);
        if (next === 'none') return update(forBox ? null : { to: null, newTab: false });
        if (next === 'section') return update({ to: homeAnchors[0].to, newTab: false });
        update({ to: next === 'menu' ? destinations[0].to : '', newTab: item?.newTab ?? false });
    }
    return (
        <>
            <div className={type === 'url' ? 'banner-target custom-url' : 'banner-target'}>
                <label>
                    {prefix}연결 유형
                    <select value={type} onChange={(e) => changeType(e.target.value)}>
                        {forBox && <option value="inherit">배너와 동일</option>}
                        <option value="none">연결 안 함</option>
                        <option value="menu">사이트 메뉴</option>
                        <option value="section">이 페이지 안에서 이동</option>
                        <option value="url">주소 직접 입력</option>
                    </select>
                </label>
                {type === 'url' ? (
                    <label className="link-address">
                        {prefix}링크 주소
                        <input
                            value={to}
                            required
                            placeholder="https:// 또는 /courses/1"
                            onChange={(e) => {
                                setDirect(true);
                                update({ to: e.target.value.trim(), newTab: item.newTab });
                            }}
                        />
                    </label>
                ) : (
                    active && (
                        <label>
                            {prefix}
                            {section ? '이동할 위치' : '연결 메뉴'}
                            <select
                                value={to}
                                onChange={(e) =>
                                    update({ to: e.target.value, newTab: item.newTab })
                                }
                            >
                                {(section ? homeAnchors : destinations).map((entry) => (
                                    <option key={entry.to} value={entry.to}>
                                        {entry.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )
                )}
                {active && !section && (
                    <label>
                        {prefix}여는 방법
                        <select
                            value={item.newTab ? 'new' : 'same'}
                            onChange={(e) => update({ to, newTab: e.target.value === 'new' })}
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
