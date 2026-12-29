import {
    studyDefaults,
    blockDefaults,
    screens,
    mainIds,
    subIds,
} from '../../../../shared/site-objects.mjs';
import { menuById, defaultMenu } from '../SharedObjects';
import { RangeField } from '../DesignFields';

function MenuOrder({ label, ids, value, change }) {
    const order = [...value, ...ids.filter((id) => !value.includes(id))];
    function move(id, by) {
        const next = value.slice(),
            index = value.indexOf(id);
        next.splice(index, 1);
        next.splice(index + by, 0, id);
        change(next);
    }
    return (
        <fieldset>
            <legend>{label}</legend>
            {order.map((id) => {
                const name = menuById[id].label,
                    index = value.indexOf(id);
                return (
                    <div className="object-order" key={id}>
                        <label>
                            <input
                                type="checkbox"
                                checked={index >= 0}
                                disabled={
                                    label === '주요 메뉴' && index === 0 && value.length === 1
                                }
                                onChange={() =>
                                    change(
                                        index >= 0 ? value.filter((k) => k !== id) : [...value, id],
                                    )
                                }
                            />
                            {name}
                        </label>
                        <button
                            disabled={index < 1}
                            aria-label={name + ' 순서 앞으로'}
                            onClick={() => move(id, -1)}
                        >
                            앞으로
                        </button>
                        <button
                            disabled={index < 0 || index === value.length - 1}
                            aria-label={name + ' 순서 뒤로'}
                            onClick={() => move(id, 1)}
                        >
                            뒤로
                        </button>
                    </div>
                );
            })}
        </fieldset>
    );
}
export function NavigationOptions({ value = defaultMenu, change }) {
    const patch = (data) => change({ ...value, ...data });
    return (
        <div className="navigation-options">
            <MenuOrder
                label="주요 메뉴"
                ids={mainIds}
                value={value.main}
                change={(main) => patch({ main })}
            />
            <MenuOrder
                label="소개 하위 메뉴"
                ids={subIds}
                value={value.sub}
                change={(sub) => patch({ sub })}
            />
            <fieldset>
                <legend>소개 드롭다운</legend>
                <label>
                    열기
                    <select
                        value={value.trigger}
                        onChange={(e) => patch({ trigger: e.target.value })}
                    >
                        <option value="hover">마우스 올림 또는 클릭</option>
                        <option value="click">클릭만</option>
                    </select>
                </label>
                {!value.sub.length && <small>하위 메뉴가 없으면 학원 소개로 이동합니다.</small>}
            </fieldset>
        </div>
    );
}

export function PlacementOptions({ item, study, change, picked, select }) {
    const { pages, positions = {}, place } = item;
    const page = pages.includes(picked) ? picked : '';
    const pos = positions[page] ?? place;
    const custom = Object.hasOwn(positions, page);
    function update(next) {
        const origin = pos.slot === 'free' ? (study ? studyDefaults : blockDefaults).place : pos;
        const point = { ...origin, ...next };
        if (!study) point.x = Math.min(point.x, 100 - point.width);
        change(page ? { positions: { ...positions, [page]: point } } : { place: point });
    }
    function inherit() {
        const next = { ...positions };
        delete next[page];
        change({ positions: next });
    }
    return (
        <div className="shared-rules">
            <fieldset>
                <legend>표시 페이지</legend>
                <div className="shared-pages">
                    {Object.entries(screens).map(([id, name]) => (
                        <label key={id}>
                            <input
                                type="checkbox"
                                checked={pages.includes(id)}
                                onChange={(e) =>
                                    change({
                                        pages: e.target.checked
                                            ? [...pages, id]
                                            : pages.filter((k) => k !== id),
                                    })
                                }
                            />
                            {name}
                        </label>
                    ))}
                </div>
                {study && (
                    <label className="global-mobile">
                        <input
                            type="checkbox"
                            checked={!!item.mobile}
                            onChange={(e) => change({ mobile: e.target.checked })}
                        />
                        모바일에서도 본문 위에 표시
                    </label>
                )}
            </fieldset>
            <fieldset>
                <legend>배치</legend>
                <div className="global-row">
                    <select
                        aria-label="위치 설정 대상"
                        value={page}
                        onChange={(e) => select(e.target.value)}
                    >
                        <option value="">공통 위치</option>
                        {pages.map((id) => (
                            <option key={id} value={id}>
                                {screens[id]}
                                {positions[id] ? ' · 개별' : ''}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="표시 위치"
                        value={pos.slot}
                        onChange={(e) => update({ slot: e.target.value })}
                    >
                        {pos.slot === 'free' && <option value="free">자유 배치</option>}
                        {study ? (
                            <>
                                <option value="left">왼쪽</option>
                                <option value="right">오른쪽</option>
                            </>
                        ) : (
                            <>
                                <option value="top">헤더 아래</option>
                                <option value="before">본문 위</option>
                                <option value="after">본문 아래</option>
                                <option value="bottom">푸터 위</option>
                            </>
                        )}
                    </select>
                    {page && (
                        <button disabled={!custom} onClick={inherit}>
                            {custom ? '공통 위치로 복원' : '공통 위치 사용 중'}
                        </button>
                    )}
                </div>
                {pos.slot === 'free' ? (
                    <span>
                        가로 {pos.width / 100}% · 높이 {pos.height}px
                    </span>
                ) : (
                    <div className="global-row">
                        <RangeField
                            label="표시 너비"
                            min={study ? 140 : 15}
                            max={study ? 320 : 100}
                            value={pos.width}
                            unit={study ? 'px' : '%'}
                            onChange={(width) => update({ width })}
                        />
                        {!study && (
                            <RangeField
                                label="왼쪽 여백"
                                min={0}
                                max={100 - pos.width}
                                value={pos.x}
                                unit="%"
                                onChange={(x) => update({ x })}
                            />
                        )}
                        <RangeField
                            label="위쪽 여백"
                            min={0}
                            max={600}
                            value={pos.top}
                            onChange={(top) => update({ top })}
                        />
                    </div>
                )}
            </fieldset>
        </div>
    );
}
