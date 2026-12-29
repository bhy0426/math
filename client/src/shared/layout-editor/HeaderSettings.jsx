import { useState } from 'react';
import { setOption } from '../../../../shared/site-design.mjs';
import { menuOptions, menuStyle } from '../site-design';
import { ColorField, RangeField, PaintFields } from '../DesignFields';

const states = { normal: '기본', hover: '올림', pressed: '누름', selected: '선택' };

export default function HeaderSettings({ value = {}, onChange }) {
    const [id, select] = useState('home');
    const [state, setState] = useState('normal');
    const item = menuOptions.find((item) => item.id === id);
    const menu = value.menus?.[id] ?? {};
    const change = (key, next) => onChange(setOption(value, key, next));
    const changeMenu = (next) => change('menus', setOption(value.menus, id, next));
    const field = (key, next) => changeMenu(setOption(menu, key, next));
    const background = item.child ? '#ffffff' : (value.background ?? '#ffffff');
    return (
        <div className="design-fields">
            <details open>
                <summary>상단 바</summary>
                <div className="design-grid">
                    <ColorField
                        label="헤더 배경"
                        fallback="#ffffff"
                        value={value.background}
                        onChange={(v) => change('background', v)}
                    />
                    <ColorField
                        label="아래 구분선"
                        fallback="#ebe8e3"
                        value={value.line}
                        onChange={(v) => change('line', v)}
                    />
                    <RangeField
                        label="최소 높이"
                        min={60}
                        max={144}
                        fallback={80}
                        value={value.height}
                        onChange={(v) => change('height', v)}
                    />
                    <RangeField
                        label="로고 너비"
                        min={100}
                        max={240}
                        fallback={174}
                        value={value.logoWidth}
                        onChange={(v) => change('logoWidth', v)}
                    />
                    <RangeField
                        label="메뉴 간격"
                        min={0}
                        max={80}
                        fallback={50}
                        value={value.gap}
                        onChange={(v) => change('gap', v)}
                    />
                </div>
                <small>좁은 화면에서는 로고 크기와 간격을 화면에 맞춥니다.</small>
            </details>
            <details open>
                <summary>메뉴별 서식</summary>
                <div className="design-grid">
                    <label>
                        메뉴 선택
                        <select value={id} onChange={(e) => select(e.target.value)}>
                            {menuOptions.map((entry) => (
                                <option key={entry.id} value={entry.id}>
                                    {entry.child ? '소개 / ' : ''}
                                    {entry.label}
                                </option>
                            ))}
                        </select>
                    </label>
                    <div className="header-preview" style={{ background }}>
                        <span className="header-sample" data-state={state} style={menuStyle(menu)}>
                            {item.label}
                        </span>
                    </div>
                </div>
                <div className="design-states" role="group" aria-label="메뉴 상태">
                    {Object.entries(states).map(([key, label]) => (
                        <button
                            type="button"
                            key={key}
                            aria-pressed={key === state}
                            onClick={() => setState(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="design-grid">
                    <PaintFields
                        label={states[state]}
                        value={menu[state]}
                        onChange={(v) => field(state, v)}
                        color={state === 'normal' ? '#211f1c' : '#c33b0f'}
                        bg={state === 'normal' ? background : (menu.normal?.bg ?? background)}
                    />
                </div>
                <div className="design-grid">
                    <label>
                        글꼴
                        <select
                            value={menu.font ?? ''}
                            onChange={(e) => field('font', e.target.value || undefined)}
                        >
                            <option value="">기본 글꼴</option>
                            <option value="sans">고딕</option>
                            <option value="serif">명조</option>
                            <option value="mono">고정폭</option>
                        </select>
                    </label>
                    <RangeField
                        label="글자 크기"
                        min={12}
                        max={28}
                        fallback={item.child ? 17 : 19}
                        value={menu.size}
                        onChange={(v) => field('size', v)}
                    />
                    <RangeField
                        label="굵기"
                        min={300}
                        max={900}
                        step={50}
                        unit=""
                        fallback={item.child ? 550 : 650}
                        value={menu.weight}
                        onChange={(v) => field('weight', v)}
                    />
                    <RangeField
                        label="자간"
                        min={-2}
                        max={6}
                        fallback={-1}
                        value={menu.spacing}
                        onChange={(v) => field('spacing', v)}
                    />
                    <RangeField
                        label="좌우 안쪽 여백"
                        min={0}
                        max={32}
                        fallback={0}
                        value={menu.padding}
                        onChange={(v) => field('padding', v)}
                    />
                    <button
                        type="button"
                        disabled={!value.menus?.[id]}
                        onClick={() => changeMenu(undefined)}
                    >
                        이 메뉴 초기화
                    </button>
                </div>
            </details>
            <button
                type="button"
                disabled={!Object.keys(value).length}
                onClick={() => onChange(undefined)}
            >
                헤더·메뉴 전체 초기화
            </button>
        </div>
    );
}
