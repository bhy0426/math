import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

// 소개와 학원 관리가 마우스, 키보드, 터치 동작을 공유한다.
export default function DropdownMenu({ label, items, activeTo }) {
    const location = useLocation();
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const trigger = useRef(null);
    const openedByHover = useRef(false);
    const panelId = useId();

    function close() {
        openedByHover.current = false;
        setOpen(false);
    }

    useEffect(close, [location.pathname, location.search, location.hash]);
    useEffect(() => {
        if (!open) return;
        function outside(event) {
            if (!root.current?.contains(event.target)) close();
        }
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open]);

    return (
        <div
            className="menu-dropdown"
            ref={root}
            onPointerEnter={(event) => {
                if (event.pointerType === 'mouse' && !open) {
                    openedByHover.current = true;
                    setOpen(true);
                }
            }}
            onPointerLeave={() => {
                if (!root.current.contains(document.activeElement)) close();
            }}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) close();
            }}
            onKeyDown={(event) => {
                if (event.key === 'Escape' && open) {
                    event.preventDefault();
                    event.stopPropagation();
                    close();
                    trigger.current.focus();
                }
            }}
        >
            <button
                ref={trigger}
                type="button"
                className={`menu-dropdown-trigger${activeTo ? ' is-active' : ''}`}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => {
                    if (openedByHover.current) {
                        openedByHover.current = false;
                        setOpen(true);
                    } else setOpen((value) => !value);
                }}
            >
                {label}
            </button>
            <ul id={panelId} className="menu-dropdown-panel" hidden={!open}>
                {items.map((tab) => (
                    <li key={tab.to}>
                        <Link
                            className="menu-dropdown-link"
                            to={tab.to}
                            aria-current={tab.to === activeTo ? 'page' : undefined}
                            onClick={close}
                        >
                            {tab.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
