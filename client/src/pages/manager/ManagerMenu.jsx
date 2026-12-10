import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { managerNavigation, managerTabPath } from './navigation';

// 링크는 기존 주소를 사용한다. React Router의 미저장 편집 확인도 그대로 거친다.
export default function ManagerMenu() {
    const { emailEnabled } = useAuth();
    const location = useLocation();
    const [params] = useSearchParams();
    const { items, active } = managerNavigation(emailEnabled, params.get('tab') || undefined);
    const [open, setOpen] = useState(false);
    const root = useRef(null);
    const trigger = useRef(null);
    const openedByHover = useRef(false);
    const panelId = useId();
    const onManagerPage = location.pathname === '/manager';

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
            className="manager-menu"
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
                className={`manager-menu-trigger${onManagerPage ? ' is-active' : ''}`}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => {
                    if (openedByHover.current) {
                        openedByHover.current = false;
                        setOpen(true);
                    } else setOpen((value) => !value);
                }}
            >
                학원 관리
            </button>
            <ul id={panelId} className="manager-menu-panel" hidden={!open}>
                {items.map((tab) => (
                    <li key={tab.id}>
                        <Link
                            className="manager-menu-link"
                            to={managerTabPath(tab)}
                            aria-current={
                                onManagerPage && tab.id === active?.id ? 'page' : undefined
                            }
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
