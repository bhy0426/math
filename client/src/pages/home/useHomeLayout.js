import { useLayoutEffect, useState } from 'react';
import useEditHistory from '../../shared/useEditHistory';
import { captureLayout, changeRange } from './free-position.mjs';

// 처음 측정한 좌표는 화면에만 쓴다. 편집을 여는 것만으로 저장 대상이 생기지 않는다.
export default function useHomeLayout(grid, active, original) {
    const [measured, setMeasured] = useState(null);
    const [pending, setPending] = useState(null);
    const { remember, undo, redo, reset } = useEditHistory(pending, setPending);
    const layout = active ? (pending ?? measured ?? original) : original;
    const changed = !!pending && JSON.stringify(pending) !== JSON.stringify(original);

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

    function update(next) {
        remember(pending);
        setPending(next);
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
        expand: () => update(changeRange(grid.current, layout)),
    };
}
