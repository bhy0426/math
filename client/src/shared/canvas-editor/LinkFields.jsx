import { useContext, useState } from 'react';
import {
    currentLink,
    destinations,
    homeAnchors,
    pageAnchors,
} from '../../../../shared/banner-links.mjs';
import { GalleryActions } from './GalleryActions';
import { CanvasPagePath } from './CanvasView';

export default function LinkFields({
    item,
    update,
    forBox = false,
    allowInherit = false,
    area = false,
}) {
    const gallery = useContext(GalleryActions);
    const prefix = area ? '영역 ' : forBox ? '상자 ' : '';
    const to = currentLink(item?.to);
    const pathname = useContext(CanvasPagePath);
    const local = pathname === '/' ? [] : pageAnchors(pathname);
    const options = { menu: destinations, section: homeAnchors, local };
    // 메뉴와 현재 페이지 위치가 같아도 선택한 입력 방식을 유지한다.
    const [method, setMethod] = useState();
    function currentType() {
        if (item?.action) return item.action;
        if (allowInherit && item === undefined) return 'inherit';
        if (!item || to === null) return 'none';
        if (homeAnchors.some((entry) => entry.to === to)) return 'section';
        if (method === 'url') return 'url';
        if (!item.newTab && method !== 'menu' && local.some((entry) => entry.to === to))
            return 'local';
        if (destinations.some((entry) => entry.to === to)) return 'menu';
        return 'url';
    }
    const type = currentType();
    const section = type === 'section' || type === 'local';
    const active = !item?.action && type !== 'inherit' && type !== 'none';
    function linkHint() {
        if ((area || forBox) && !gallery?.label && (!active || item?.action))
            return '사진 상자를 선택하고 서식에서 사진 묶음을 만들면 이전·다음을 연결할 수 있습니다.';
        if (item?.action) return '이 영역 안에서만 넘깁니다.';
        if (area) return '버튼과 개별 링크가 먼저 동작합니다.';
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
        if (type === 'local') return '현재 탭에서 이 페이지의 선택한 위치로 이동합니다.';
        if (['#courses', '#boards'].includes(to))
            return '비회원에게는 해당 위치에 로그인 안내가 보입니다.';
        return '현재 탭에서 메인 화면의 선택한 위치로 이동합니다.';
    }
    function changeType(next) {
        setMethod(next);
        if (['previous', 'next', 'group-previous', 'group-next'].includes(next))
            return update({ action: next });
        if (next === 'inherit') return update(undefined);
        if (next === 'none') return update(forBox || area ? null : { to: null, newTab: false });
        if (next === 'section' || next === 'local')
            return update({ to: options[next][0].to, newTab: false });
        update({ to: next === 'menu' ? destinations[0].to : '', newTab: item?.newTab ?? false });
    }
    return (
        <>
            <div className={type === 'url' ? 'link-target custom-url' : 'link-target'}>
                <label>
                    {prefix}연결 유형
                    <select value={type} onChange={(e) => changeType(e.target.value)}>
                        {allowInherit && <option value="inherit">배너와 동일</option>}
                        <option value="none">연결 안 함</option>
                        {(forBox || area) && (
                            <>
                                <option disabled={!gallery?.label} value="previous">
                                    이전 {gallery?.label || '사진'}
                                </option>
                                <option disabled={!gallery?.label} value="next">
                                    다음 {gallery?.label || '사진'}
                                </option>
                                {gallery?.native && gallery.hasSlides && (
                                    <>
                                        <option value="group-previous">사진 묶음 이전</option>
                                        <option value="group-next">사진 묶음 다음</option>
                                    </>
                                )}
                            </>
                        )}
                        <option value="menu">사이트 메뉴</option>
                        {local.length > 0 && <option value="local">이 페이지 안에서 이동</option>}
                        <option value="section">
                            {pathname !== '/' || (forBox && !allowInherit)
                                ? '메인 화면의 특정 위치'
                                : '이 페이지 안에서 이동'}
                        </option>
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
                                setMethod('url');
                                update({ to: e.target.value.trim(), newTab: !!item.newTab });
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
                                    update({ to: e.target.value, newTab: !!item.newTab })
                                }
                            >
                                {options[type].map((entry) => (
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
