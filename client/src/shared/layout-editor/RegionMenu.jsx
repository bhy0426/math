import { useLayoutConfig } from './useLayoutState';
import { useLayoutEffect, useRef, useState } from 'react';
import { regionScale, maxCustomSections } from '../../../../shared/region-layout.mjs';
import { createPortal } from 'react-dom';
import {
    groupShift,
    shifted,
    layerTargets,
    moveRegion,
    nextRegionId,
    removeRegion,
} from './regions.mjs';
import { pastePosition, place } from './free-position.mjs';
import { zoneBox, localPoint, commonShift, movementLimits } from './zones.mjs';

// 선택에 제한된 영역이 섞이면 전체 작업을 막아 일부만 바뀌지 않게 한다.
export function useRegionActions(items, fallback = '영역 편집') {
    const { canCopy, canDelete, canEdit, editLabel } = useLayoutConfig();
    const copy = !canCopy || items.every(canCopy);
    const remove = !canDelete || items.every(canDelete);
    const item = items.length === 1 ? items[0] : null;
    return {
        copy,
        duplicate: copy,
        cut: copy && remove,
        delete: remove,
        label: item && (!canEdit || canEdit(item)) ? (editLabel?.(item) ?? fallback) : null,
    };
}

// 상단과 우클릭 메뉴가 같은 레이어 순서를 사용한다.
export function LayerButtons({ layout, index, update, menu }) {
    return layerTargets(layout, index).map(([label, target]) => (
        <button
            key={label}
            type="button"
            role={menu ? 'menuitem' : undefined}
            disabled={target == null || index === target}
            onClick={() => update(moveRegion(layout, index, target))}
        >
            {label}
        </button>
    ));
}

function Menu({ point, close, children }) {
    const panel = useRef(null);
    useLayoutEffect(() => {
        const node = panel.current;
        const { width, height } = node.getBoundingClientRect();
        node.style.left = Math.max(6, Math.min(point.x, window.innerWidth - width - 8)) + 'px';
        node.style.top = Math.max(6, Math.min(point.y, window.innerHeight - height - 8)) + 'px';
        node.querySelector('button:enabled')?.focus({ preventScroll: true });
        function outside(event) {
            if (!node.contains(event.target)) close();
        }
        function keys(event) {
            if (event.key === 'Escape' || event.key === 'Tab') return close();
            if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            const buttons = Array.from(node.querySelectorAll('button:enabled'));
            const at = buttons.indexOf(document.activeElement);
            buttons[
                (at + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length
            ]?.focus();
        }
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', keys);
        window.addEventListener('scroll', outside, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('pointerdown', outside, true);
            document.removeEventListener('keydown', keys);
            window.removeEventListener('scroll', outside, true);
            window.removeEventListener('resize', close);
        };
    }, [point]);
    return createPortal(
        <div
            ref={panel}
            role="menu"
            data-editor-shortcuts=""
            className="region-menu"
            aria-label="영역 작업"
            onContextMenu={(event) => event.preventDefault()}
            onClick={(event) => {
                if (event.target.closest('button:enabled')) close();
            }}
        >
            {children}
        </div>,
        document.body,
    );
}

// 복사한 내용은 편집 중 메모리에만 보관한다.
export default function useRegionMenu({
    grid,
    page,
    layout,
    select,
    group,
    sections,
    edit,
    update,
    add,
    undo,
    redo,
}) {
    const [point, setPoint] = useState(null);
    const { regionName, copyRegion, defaultLayout, name } = useLayoutConfig();
    const [clipboard, copy] = useState(null);
    const close = () => setPoint(null);
    const index = layout.findIndex(({ id }) => id === point?.id);
    const item = layout[index];
    const next = nextRegionId(layout);
    const multiple = group.length > 1;
    const allowed = useRegionActions(group);

    function open(event) {
        if (event.target.closest('.region-settings')) return;
        event.preventDefault();
        const id = event.target.closest('[data-region]')?.dataset.region;
        if (!group.some((r) => r.id === id)) select(id);
        setPoint({
            id,
            x: event.clientX,
            y: event.clientY,
            // 한 열로 보이는 좁은 화면의 좌표로 PC 배치를 덮어쓰지 않는다.
            position:
                window.innerWidth > 980
                    ? pastePosition(grid.current, event.clientX, event.clientY)
                    : undefined,
        });
    }
    function snapshot(items) {
        return items.map((item) => copyRegion(item, item.id, sections));
    }
    function paste(items, position) {
        if (!items?.length) return;
        const result = [...layout];
        const ids = [];
        const free = !!layout[0].position;
        const wide = layout[0].position?.wide;
        const copies = items.map((item) => {
            const copy = structuredClone(item);
            if (!free) delete copy.position;
            else {
                copy.position ??= {
                    x: 0,
                    y: 0,
                    width: Math.round((copy.width * regionScale) / 12),
                };
                if (wide) copy.position.wide = true;
                else delete copy.position.wide;
                return place(copy, {});
            }
            return copy;
        });
        const origin = copies[0].position;
        const desktop = free && page && window.innerWidth > 980;
        const point = desktop && position ? localPoint(page, origin, position) : position;
        let delta;
        if (free && copies.length > 1) {
            const dx = point ? Math.round(point.x - origin.x) : 0;
            const dy = point ? Math.round(point.y - origin.y) : 32;
            if (desktop)
                delta = commonShift(
                    movementLimits(grid.current, page, copies),
                    (dx * zoneBox(page, origin).width) / regionScale,
                    dy,
                );
            else {
                const common = groupShift(copies, dx, dy);
                delta = Object.fromEntries(copies.map((item) => [item.id, common]));
            }
        }
        for (const item of copies) {
            const id = nextRegionId(result);
            if (!id) return window.alert('복사할 영역 수만큼 빈 자리가 필요합니다.');
            ids.push(id);
            const placed = delta
                ? shifted(item, delta[item.id])
                : free
                  ? place(
                        item,
                        point ?? { y: origin.y + 32 },
                        desktop ? zoneBox(page, origin) : null,
                        item.height,
                    )
                  : item;
            result.push({ ...placed, id });
        }
        update(result);
        select(ids);
    }
    function remove(items, cut) {
        const message =
            items.length > 1
                ? '선택한 ' + items.length + '개 영역을 지울까요? 기본 영역은 복원할 수 있습니다.'
                : items[0].boxes || items[0].source
                  ? '이 영역을 삭제할까요?'
                  : name + '에서 이 영역을 숨기시겠어요? 원본은 유지되고 복원할 수 있습니다.';
        const remaining = items.reduce(removeRegion, layout);
        if (cut) {
            if (remaining.length + items.length > defaultLayout.length + maxCustomSections)
                return window.alert('붙여넣을 수 있는 자리가 부족합니다.');
            copy(snapshot(items));
        } else if (!window.confirm(message)) return;
        select(null);
        update(remaining);
    }
    // 키보드와 우클릭 메뉴 모두 같은 선택 집합을 사용한다.
    function command(action) {
        close();
        if (action === 'undo') return undo?.();
        if (action === 'redo') return redo?.();
        if (action === 'paste') return paste(clipboard, point?.position);
        if ((point && !item) || !group.length || !allowed[action]) return;
        if (action === 'copy') copy(snapshot(group));
        if (action === 'duplicate') paste(snapshot(group));
        if (action === 'delete' || action === 'cut') remove(group, action === 'cut');
    }
    const button = (label, run, key, danger = false) => (
        <button
            role="menuitem"
            type="button"
            disabled={!run}
            onClick={run || undefined}
            className={danger ? 'danger' : ''}
        >
            {label}
            {key && <kbd>{key}</kbd>}
        </button>
    );
    const menu = point && (
        <Menu key={point.x + ',' + point.y} point={point} close={close}>
            <strong>
                {multiple ? group.length + '개 영역' : item ? regionName(item) : '빈 공간'}
            </strong>
            {item && (
                <>
                    {!multiple && (
                        <>
                            {allowed.label && (
                                <>
                                    {button(allowed.label, () => edit(item.id))}
                                    <hr />
                                </>
                            )}
                            <LayerButtons layout={layout} index={index} update={update} menu />
                        </>
                    )}
                    <hr />
                    {button('복사', allowed.copy && (() => command('copy')), 'Ctrl+C')}
                    {button(
                        '잘라내기',
                        allowed.cut && (next || item.boxes || item.source)
                            ? () => command('cut')
                            : null,
                        'Ctrl+X',
                    )}
                    {button(
                        '복제',
                        allowed.duplicate && next && (() => command('duplicate')),
                        'Ctrl+D',
                    )}
                </>
            )}
            {button('붙여넣기', next && clipboard && (() => command('paste')), 'Ctrl+V')}
            {!item && button('새 영역 추가', next && (() => add(point.position)))}
            {item && button('삭제', allowed.delete && (() => command('delete')), 'Del', true)}
            <hr />
            {button('되돌리기', undo, 'Ctrl+Z')}
            {button('다시 실행', redo, 'Ctrl+Shift+Z')}
            {!next && <small>추가 영역이 가득 찼습니다.</small>}
        </Menu>
    );
    return {
        open,
        close,
        command,
        menu,
        reset: () => {
            close();
            copy(null);
        },
        copied:
            clipboard &&
            (clipboard.length === 1 ? regionName(clipboard[0]) : clipboard.length + '개 영역'),
    };
}
