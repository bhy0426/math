import { useLayoutEffect, useState } from 'react';
import useEditHistory from '../../shared/useEditHistory';
import { captureLayout, changeRange } from './free-position.mjs';

// 처음 측정한 좌표는 화면에만 쓴다. 편집을 여는 것만으로 저장 대상이 생기지 않는다.
export default function useHomeLayout(grid, active, original, defaultMargins, defaultHeader) {
    const [measured, setMeasured] = useState(null);
    const [pending, setPending] = useState(null);
    const { remember, undo, redo, reset } = useEditHistory(pending, setPending);
    const layout = active ? (pending?.layout ?? measured ?? original) : original;
    const margins = active && pending ? pending.margins : defaultMargins;
    const headerScroll = active && pending ? pending.headerScroll : defaultHeader;
    const changed =
        !!pending &&
        JSON.stringify(pending) !==
            JSON.stringify({
                layout: original,
                margins: defaultMargins,
                headerScroll: defaultHeader,
            });
    // CSS에서 스크롤바 너비를 뺀 실제 뷰포트를 기준으로 좌우 간격을 계산한다.
    useLayoutEffect(() => {
        const node = grid.current;
        if (!node || !margins) return;
        const size = () =>
            node.style.setProperty('--page-width', document.documentElement.clientWidth + 'px');
        size();
        const observer = new ResizeObserver(size);
        observer.observe(document.documentElement);
        return () => observer.disconnect();
    }, [grid, margins]);

    useLayoutEffect(() => {
        if (!active || original[0].position || pending || measured) return;
        const desktop = window.matchMedia('(min-width: 981px)');
        function measure() {
            if (desktop.matches) setMeasured(captureLayout(grid.current, original));
        }
        measure();
        desktop.addEventListener('change', measure);
        return () => desktop.removeEventListener('change', measure);
    }, [active, original, pending, measured, grid]);

    function update(next, nextMargins = margins, header = headerScroll) {
        remember(pending);
        setPending({ layout: next, margins: nextMargins ?? undefined, headerScroll: header });
    }

    function switchLayout() {
        if (!layout[0].position) {
            update(captureLayout(grid.current, layout));
        } else if (window.confirm('현재 순서로 자동 정렬할까요? 저장 전에는 되돌릴 수 있습니다.')) {
            update(layout.map(({ position, ...item }) => item));
        }
    }

    function clear() {
        reset();
        setPending(null);
        setMeasured(null);
    }

    return {
        layout,
        changed,
        update,
        clear,
        switchLayout,
        undo,
        redo,
        margins,
        headerScroll,
        setMargins: (value) => update(layout, value ?? null),
        expand: () => update(changeRange(grid.current, layout), null),
    };
}
