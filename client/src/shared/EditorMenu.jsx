import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
export default function Menu({ point, close, children, title = '영역 작업', onKeyDown }) {
    const panel = useRef(null);
    useLayoutEffect(() => {
        const node = panel.current;
        const { width, height } = node.getBoundingClientRect();
        node.style.left = Math.max(6, Math.min(point.x, window.innerWidth - width - 8)) + 'px';
        node.style.top = Math.max(6, Math.min(point.y, window.innerHeight - height - 8)) + 'px';
        node.querySelector('button:enabled')?.focus({ preventScroll: true });
        // 메뉴가 열린 뒤에 전달된 이전 스크롤 알림은 무시한다.
        const { scrollX, scrollY } = window;
        function outside(event) {
            if (
                event.type === 'scroll' &&
                event.target === document &&
                window.scrollX === scrollX &&
                window.scrollY === scrollY
            )
                return;
            if (!node.contains(event.target)) close();
        }
        function keys(event) {
            if (event.key === 'Escape' || event.key === 'Tab') {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                }
                close();
                point.anchor?.focus({ preventScroll: true });
                return;
            }
            if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            const buttons = Array.from(node.querySelectorAll('button:enabled'));
            const at = buttons.indexOf(document.activeElement);
            buttons[
                (at + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length
            ]?.focus();
        }
        document.addEventListener('pointerdown', outside, true);
        document.addEventListener('keydown', keys, true);
        window.addEventListener('scroll', outside, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('pointerdown', outside, true);
            document.removeEventListener('keydown', keys, true);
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
            aria-label={title}
            onKeyDown={onKeyDown}
            onContextMenu={(event) => event.preventDefault()}
            onClick={(event) => {
                if (event.target.closest('button:enabled')) {
                    point.anchor?.focus({ preventScroll: true });
                    close();
                }
            }}
        >
            {children}
        </div>,
        point.host ?? document.body,
    );
}

const labels = {
    undo: '실행 취소',
    redo: '다시 실행',
    copy: '복사',
    cut: '잘라내기',
    paste: '붙여넣기',
    duplicate: '복제',
    delete: '삭제',
    save: '저장',
    all: '전체 선택',
};
const keys = {
    undo: 'Ctrl+Z',
    redo: 'Ctrl+Shift+Z',
    copy: 'Ctrl+C',
    cut: 'Ctrl+X',
    paste: 'Ctrl+V',
    duplicate: 'Ctrl+D',
    delete: 'Del',
    save: 'Ctrl+S',
    all: 'Ctrl+A',
};

export function useEditorMenu() {
    const [point, setPoint] = useState(null);
    function open(e) {
        if (e.target.isContentEditable || e.target.closest('input,textarea,select')) return;
        e.preventDefault();
        e.stopPropagation();
        setPoint({
            x: e.clientX,
            y: e.clientY,
            host: e.target.closest('dialog'),
            anchor: e.currentTarget,
        });
    }
    const close = () => setPoint(null);
    function render(title, entries, onKeyDown) {
        if (!point) return null;
        return (
            <Menu {...{ title, point, close, onKeyDown }}>
                <strong>{title}</strong>
                {entries.filter(Boolean).map(([id, run, label]) => (
                    <button
                        key={id}
                        type="button"
                        role="menuitem"
                        disabled={!run}
                        className={id === 'delete' ? 'danger' : ''}
                        onClick={run || undefined}
                    >
                        {label || labels[id]}
                        {keys[id] && <kbd>{keys[id]}</kbd>}
                    </button>
                ))}
            </Menu>
        );
    }
    return { open, close, render, point };
}
