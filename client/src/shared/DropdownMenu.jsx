import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

// 링크 목록은 마우스를 올려도 열고, 직접 전달한 패널은 클릭할 때만 연다.
export default function DropdownMenu({ label, items, activeTo, children, className = '' }) {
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

    useEffect(close, [location.key]);
    useEffect(() => {
        if (!open) return;
        function outside(event) {
            if (!root.current?.contains(event.target)) close();
        }
        function escape(event) {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            close();
            trigger.current?.focus();
        }
        document.addEventListener('pointerdown', outside);
        document.addEventListener('focusin', outside);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('focusin', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);

    return (
        <div
            className={`menu-dropdown ${className}`}
            ref={root}
            onPointerEnter={(event) => {
                if (!children && event.pointerType === 'mouse' && !open) {
                    openedByHover.current = true;
                    setOpen(true);
                }
            }}
            onPointerLeave={() => {
                if (!children && !root.current.contains(document.activeElement)) close();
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
            {children ? (
                <div id={panelId} className="menu-dropdown-panel" hidden={!open}>
                    {open && children}
                </div>
            ) : (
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
            )}
        </div>
    );
}
