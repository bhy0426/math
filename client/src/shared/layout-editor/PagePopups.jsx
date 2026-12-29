import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import CanvasView from '../canvas-editor/CanvasView';
import { useLayoutConfig } from './useLayoutState';
import { footerHeight, koreanDay, popupRect } from './popup-position.mjs';
import './page-popups.css';

function viewportSize() {
    return { width: document.documentElement.clientWidth, height: window.innerHeight };
}

export function useViewport() {
    const [size, setSize] = useState(viewportSize);
    useEffect(() => {
        const read = () => setSize(viewportSize());
        window.addEventListener('resize', read);
        return () => window.removeEventListener('resize', read);
    }, []);
    return size;
}

export function PopupFrame({ item, rect, preview, children, close, ...props }) {
    return (
        <section
            {...props}
            aria-label={item.name || '팝업창'}
            style={{ ...rect, height: rect.height + footerHeight }}
        >
            <div
                className="popup-picture"
                style={{ height: rect.height, backgroundColor: item.color }}
            >
                <CanvasView boxes={item.boxes} overlay preview={preview} />
            </div>
            <div className="popup-foot" style={{ height: footerHeight }}>
                <button type="button" disabled={!close} onClick={() => close(true)}>
                    오늘 하루 보지 않기
                </button>
                <button
                    type="button"
                    disabled={!close}
                    aria-label={item.name + ' 닫기'}
                    onClick={() => close(false)}
                >
                    닫기
                    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M2 2L14 14M2 14L14 2" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                </button>
            </div>
            {children}
        </section>
    );
}

export default function PagePopups({ items, preview }) {
    const { slug } = useLayoutConfig();
    const viewport = useViewport();
    const key = (id) => 'mathsite:popup:' + slug + ':' + id;
    const [closed, setClosed] = useState(() => {
        if (preview) return [];
        try {
            return items
                .filter((item) => localStorage.getItem(key(item.id)) === koreanDay())
                .map((item) => item.id);
        } catch {
            return [];
        }
    });
    const visible = items.filter((item) => item.enabled && !closed.includes(item.id));
    const narrow = viewport.width <= 680;
    const shown = narrow ? visible.slice(0, 1) : visible;
    const last = shown.at(-1)?.id;
    useEffect(() => {
        function escape(e) {
            if (
                e.key === 'Escape' &&
                !e.defaultPrevented &&
                !document.querySelector('dialog[open],:popover-open')
            )
                setClosed((prev) => [...prev, last]);
        }
        if (last) document.addEventListener('keydown', escape);
        return () => document.removeEventListener('keydown', escape);
    }, [last]);
    function dismiss(id, today) {
        setClosed((prev) => [...prev, id]);
        if (!today || preview) return;
        try {
            localStorage.setItem(key(id), koreanDay());
        } catch {
            /* 저장을 막은 브라우저에서도 닫기는 유지한다. */
        }
    }
    if (!last) return null;
    return createPortal(
        <div className="page-popups" data-preview={preview || undefined}>
            {shown.map((item) => (
                <PopupFrame
                    key={item.id}
                    className="page-popup"
                    item={item}
                    rect={popupRect(narrow ? { ...item, x: 5000, y: 5000 } : item, viewport)}
                    preview={preview}
                    close={(today) => dismiss(item.id, today)}
                />
            ))}
        </div>,
        document.body,
    );
}
