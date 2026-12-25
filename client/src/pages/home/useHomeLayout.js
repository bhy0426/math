import { useLayoutEffect, useMemo, useState } from 'react';
import { defaultLayout } from '../../../../shared/home-sections.mjs';
import { separateCopies } from './regions.mjs';
import { measurePage } from './zones.mjs';
import useEditHistory from '../../shared/useEditHistory';
import { captureLayout, changeRange } from './free-position.mjs';
import { applyPageMargins, withMargins } from './margins.mjs';

// 처음 측정한 좌표는 화면에만 쓴다. 편집을 여는 것만으로 저장 대상이 생기지 않는다.
export default function useHomeLayout(grid, active, base) {
    const { margins: defaultMargins, headerScroll: defaultHeader } = base;
    const original = useMemo(() => separateCopies(base.layout ?? defaultLayout, base), [base]);
    const [measured, setMeasured] = useState(null);
    const [pending, setPending] = useState(null);
    const { remember, undo, redo, reset } = useEditHistory(pending, setPending);
    // 눈금자를 드래그할 때는 화면만 바꾸고 놓는 순간에만 실행 기록을 남긴다.
    const [drag, previewSpacing] = useState(null);
    const layout = active ? (drag?.layout ?? pending?.layout ?? measured ?? original) : original;
    const margins = active && (drag || pending) ? (drag ?? pending).margins : defaultMargins;
    const headerScroll = active && pending ? pending.headerScroll : defaultHeader;
    const changed =
        !!pending &&
        JSON.stringify(pending) !==
            JSON.stringify({
                layout: original,
                margins: defaultMargins,
                headerScroll: defaultHeader,
            });
    useLayoutEffect(() => applyPageMargins(grid.current, margins), [grid, margins]);

    const [page, setPage] = useState(null);
    useLayoutEffect(() => {
        const node = grid.current;
        if (!node || !layout[0]?.position) return;
        function read() {
            const next = measurePage(node, layout, margins);
            setPage((old) =>
                old && Object.keys(next).every((key) => next[key] === old[key]) ? old : next,
            );
        }
        read();
        const observer = new ResizeObserver(read);
        observer.observe(node);
        observer.observe(document.documentElement);
        return () => observer.disconnect();
    }, [layout, margins, grid, active]);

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
        previewSpacing(null);
        reset();
        setPending(null);
        setMeasured(null);
    }

    // 처음 측정한 위치는 변경 전까지 저장하지 않는다. 해제한 설정도 이전 값이 남지 않게 한다.
    let sections = base;
    if (changed) {
        sections = { ...base, layout, margins, headerScroll };
        if (!margins) delete sections.margins;
        if (!headerScroll) delete sections.headerScroll;
    } else if (base.layout) {
        sections = { ...base, layout: original };
    }
    return {
        sections,
        free: !!layout[0].position,
        layout,
        page,
        changed,
        update,
        clear,
        switchLayout,
        undo,
        redo,
        margins,
        headerScroll,
        previewSpacing,
        expand: () => update(changeRange(grid.current, layout), withMargins(margins, 'body', null)),
    };
}
