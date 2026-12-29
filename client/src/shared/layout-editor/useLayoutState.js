import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { measurePage } from './zones.mjs';
import useEditHistory from '../useEditHistory';
import { captureLayout, changeRange, layoutForSave, restoreRegion } from './free-position.mjs';
import { applyPageMargins, withMargins } from './margins.mjs';

// 한 화면에서 렌더링한 도구와 포털은 같은 페이지 정의를 공유한다.
export const LayoutConfig = createContext(null);
export function useLayoutConfig() {
    return useContext(LayoutConfig);
}

// 처음 측정한 좌표는 화면에만 쓴다. 편집을 여는 것만으로 저장 대상이 생기지 않는다.
export default function useLayoutState(grid, active, base, defaults) {
    const { defaultLayout, separateCopies } = useLayoutConfig();
    const { margins: defaultMargins, headerScroll: defaultHeader } = base;
    const original = useMemo(
        () => separateCopies(base.layout ?? defaultLayout, base),
        [base, defaultLayout, separateCopies],
    );
    const [measured, setMeasured] = useState(null);
    const [pending, setPending] = useState(null);
    const { remember, undo, redo, reset } = useEditHistory(pending, setPending);
    // 눈금자를 드래그할 때는 화면만 바꾸고 놓는 순간에만 실행 기록을 남긴다.
    const [drag, previewSpacing] = useState(null);
    const source = pending?.layout ?? original;
    const measuredLayout = measured?.source === source ? measured.items : null;
    const layout = active ? (drag?.layout ?? measuredLayout ?? source) : original;
    const margins = active && (drag || pending) ? (drag ?? pending).margins : defaultMargins;
    const headerScroll = active && pending ? pending.headerScroll : defaultHeader;
    const popups = active ? (pending?.popups ?? base.popups) : base.popups;
    const layoutChanged =
        !!pending &&
        JSON.stringify([source, margins, headerScroll]) !==
            JSON.stringify([original, defaultMargins, defaultHeader]);
    // 공통값은 렌더링에만 사용한다. 다른 영역을 옮겨 저장해도 페이지 여백으로 복제하지 않는다.
    const displayMargins = useMemo(() => {
        if (!defaults || margins?.left != null || layout[0]?.position?.wide) return margins;
        return { ...defaults, ...margins };
    }, [defaults, margins, layout]);
    useLayoutEffect(() => applyPageMargins(grid.current, displayMargins), [grid, displayMargins]);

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
        if (!active || source[0].position || pending?.gridOnly || measuredLayout) return;
        const desktop = window.matchMedia('(min-width: 981px)');
        function measure() {
            if (desktop.matches)
                setMeasured({ source, items: captureLayout(grid.current, source) });
        }
        measure();
        desktop.addEventListener('change', measure);
        return () => desktop.removeEventListener('change', measure);
    }, [active, source, pending, measuredLayout, grid]);

    function update(next, nextMargins = margins, header = headerScroll) {
        remember(pending);
        setPending({
            layout: layoutForSave(next, measuredLayout),
            gridOnly: !next[0].position,
            margins: nextMargins ?? undefined,
            headerScroll: header,
            popups,
        });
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
    if (layoutChanged) {
        sections = { ...base, layout: source, margins, headerScroll };
        if (!margins) delete sections.margins;
        if (!headerScroll) delete sections.headerScroll;
    } else if (base.layout) {
        sections = { ...base, layout: original };
    }
    if (popups !== base.popups) sections = { ...sections, popups };
    return {
        sections,
        free: !!layout[0].position,
        layout,
        page,
        changed:
            layoutChanged || JSON.stringify(popups ?? []) !== JSON.stringify(base.popups ?? []),
        setPopups(items) {
            remember(pending);
            setPending({ ...pending, layout: source, margins, headerScroll, popups: items });
        },
        update,
        restore: (id) => update(restoreRegion(layout, id, grid.current, measuredLayout)),
        clear,
        switchLayout,
        undo,
        redo,
        margins,
        displayMargins,
        headerScroll,
        previewSpacing,
        expand: () => update(changeRange(grid.current, layout), withMargins(margins, 'body', null)),
    };
}
