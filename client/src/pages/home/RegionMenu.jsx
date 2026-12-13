import { useLayoutEffect, useRef, useState } from 'react';
import { regionScale } from '../../../../shared/home-sections.mjs';
import { createPortal } from 'react-dom';
import {
    copyRegion,
    layerTargets,
    moveRegion,
    nextRegionId,
    regionName,
    removeRegion,
} from './regions.mjs';
import { pastePosition, place } from './free-position.mjs';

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
    layout,
    select,
    selected,
    edit,
    update,
    add,
    undo,
    redo,
}) {
    const [point, setPoint] = useState(null);
    const [clipboard, copy] = useState(null);
    const close = () => setPoint(null);
    const index = layout.findIndex(({ id }) => id === point?.id);
    const item = layout[index];
    const next = nextRegionId(layout);

    function open(event) {
        if (event.target.closest('.region-settings')) return;
        event.preventDefault();
        const id = event.target.closest('[data-region]')?.dataset.region;
        if (id) select(id);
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
    function paste(source, position) {
        if (!source || !next) return;
        const copy = copyRegion(source, next);
        if (!copy.position && layout[0].position)
            copy.position = { x: 0, y: 0, width: Math.round((copy.width / 12) * regionScale) };
        if (copy.position) {
            if (layout[0].position?.wide) copy.position.wide = true;
            else delete copy.position.wide;
        }
        const offset = { y: (source.position?.y ?? 0) + 32 };
        const placed = layout[0].position ? place(copy, position ?? offset) : copy;
        if (!layout[0].position) delete placed.position;
        update([...layout, placed]);
        select(next);
    }
    function remove(item, cut = false) {
        const message =
            item.boxes || item.source
                ? '이 영역을 삭제할까요?'
                : '메인에서 이 영역을 숨기시겠어요? 원본은 유지되고 복원할 수 있습니다.';
        if (cut || window.confirm(message)) {
            if (cut) copy(item);
            select(null);
            update(removeRegion(layout, item));
        }
    }
    // 같은 동작을 메뉴와 키보드가 공유한다. 붙여넣기 위치만 우클릭 지점에 맞춘다.
    function command(action) {
        // 빈 곳의 메뉴에서는 이전에 선택했던 영역이 삭제되지 않게 한다.
        const target = point ? item : layout.find((r) => r.id === selected && !r.hidden);
        close();
        if (action === 'undo') return undo?.();
        if (action === 'redo') return redo?.();
        if (action === 'paste') return paste(clipboard, point?.position);
        if (!target) return;
        if (action === 'copy') copy(target);
        if (action === 'duplicate') paste(target);
        if (action === 'cut' && !next && !target.boxes && !target.source) return;
        if (action === 'delete' || action === 'cut') remove(target, action === 'cut');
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
            <strong>{item ? regionName(item.id, item.source) : '빈 공간'}</strong>
            {item && (
                <>
                    {button('객체 편집', () => edit(item.id))}
                    <hr />
                    <LayerButtons layout={layout} index={index} update={update} menu />
                    <hr />
                    {button('복사', () => command('copy'), 'Ctrl+C')}
                    {button(
                        '잘라내기',
                        next || item.boxes || item.source ? () => command('cut') : null,
                        'Ctrl+X',
                    )}
                    {button('복제', next && (() => command('duplicate')), 'Ctrl+D')}
                </>
            )}
            {button('붙여넣기', next && clipboard && (() => command('paste')), 'Ctrl+V')}
            {!item && button('새 영역 추가', next && (() => add(undefined, point.position)))}
            {item && button('삭제', () => command('delete'), 'Del', true)}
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
        copied: clipboard && regionName(clipboard.id, clipboard.source),
    };
}
