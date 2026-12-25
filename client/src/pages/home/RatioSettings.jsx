import { useLayoutEffect, useState } from 'react';
import { maxSectionHeight, validRegionRatio } from '../../../../shared/home-sections.mjs';
import { dragFree } from './free-position.mjs';

function sizeOf(id) {
    const region = document.getElementById(id);
    const body = region.querySelector('.region-body');
    return {
        width: body.offsetWidth,
        height: body.offsetHeight,
        pageWidth: region.parentElement.clientWidth,
    };
}

// 일반 배치는 콘텐츠 높이가 바뀔 수 있으므로 고정하는 순간의 실제 크기를 읽는다.
export default function RatioSettings({ item, change, box }) {
    const [size, setSize] = useState(null);
    const [draft, setDraft] = useState(null);
    const [error, setError] = useState('');
    const locked = !!item.ratio;
    useLayoutEffect(() => {
        const read = () => setSize(sizeOf(item.id));
        const observer = new ResizeObserver(read);
        observer.observe(document.getElementById(item.id).querySelector('.region-body'));
        read();
        return () => observer.disconnect();
    }, [item.id]);
    if (!size) return null;
    const pair = draft ?? item.ratio ?? [size.width, size.height];

    function apply(ratio) {
        if (!validRegionRatio(ratio)) {
            setError('가로·세로에 1~10000의 정수를 입력하세요. 비율은 1:4부터 16:1까지입니다.');
            return;
        }
        if ((size.width * ratio[1]) / ratio[0] > maxSectionHeight) {
            setError(
                '이 비율로 높이가 ' + maxSectionHeight + 'px을 넘습니다. 가로 폭을 먼저 줄이세요.',
            );
            return;
        }
        const { fixed, ...next } = item;
        change({ ...next, ratio, height: 0 });
        setError('');
        setDraft(null);
    }
    function unlock() {
        const { ratio, ...next } = item;
        change({
            ...next,
            height: Math.max(1, Math.min(maxSectionHeight, size.height)),
            fixed: true,
        });
        setError('');
        setDraft(null);
    }
    function dimension(axis, value) {
        if (!Number.isFinite(value) || value <= 0) return;
        const width = axis === 'width';
        change(
            dragFree(
                {
                    item,
                    ...size,
                    box,
                    pageWidth: box?.width ?? size.pageWidth,
                    resize: true,
                    edge: width ? 'e' : 's',
                },
                width ? value - size.width : 0,
                width ? 0 : value - size.height,
            ),
        );
    }
    return (
        <>
            {item.position &&
                ['width', 'height'].map((axis) => (
                    <label key={axis}>
                        {axis === 'width' ? '가로' : '세로'}
                        <input
                            type="number"
                            key={size[axis]}
                            min={1}
                            defaultValue={size[axis]}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') e.currentTarget.blur();
                            }}
                            onBlur={(e) => {
                                const input = e.currentTarget;
                                if (input.valueAsNumber !== size[axis])
                                    dimension(axis, input.valueAsNumber);
                                input.value = size[axis];
                            }}
                        />
                        px
                    </label>
                ))}
            <div className="ratio-controls">
                <span>비율</span>
                {pair.map((value, i) => (
                    <label key={i}>
                        {i === 1 && ':'}
                        <input
                            aria-label={i === 0 ? '가로 비율' : '세로 비율'}
                            type="number"
                            min={1}
                            max={10000}
                            value={value}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') apply(pair);
                            }}
                            onChange={(e) => {
                                const next = [...pair];
                                next[i] = e.target.value === '' ? '' : e.target.valueAsNumber;
                                setDraft(next);
                            }}
                        />
                    </label>
                ))}
                <button type="button" onClick={() => apply(pair)}>
                    비율 적용
                </button>
                <label>
                    <input
                        type="checkbox"
                        checked={locked}
                        onChange={() => (locked ? unlock() : apply(pair))}
                    />
                    비율 고정
                </label>
            </div>
            {error && <small role="alert">{error}</small>}
        </>
    );
}
