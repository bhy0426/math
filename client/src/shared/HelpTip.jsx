import { useId, useRef } from 'react';
import { Link } from 'react-router-dom';

// 네이티브 팝오버로 스크롤 영역 밖에 표시하고, 바깥 클릭과 Esc로 닫는다.
export default function HelpTip({ label, children, link, piece }) {
    const id = useId();
    const button = useRef(null);
    function place(event) {
        if (event.newState !== 'open') return;
        const popup = event.currentTarget;
        const box = button.current.getBoundingClientRect();
        const left = Math.max(
            10,
            Math.min(box.left, document.documentElement.clientWidth - popup.offsetWidth - 10),
        );
        const top =
            box.bottom + 8 + popup.offsetHeight < innerHeight
                ? box.bottom + 8
                : Math.max(8, box.top - popup.offsetHeight - 8);
        popup.style.left = left + 'px';
        popup.style.top = top + 'px';
    }
    return (
        <span className="help-tip">
            <button
                data-piece={piece}
                ref={button}
                type="button"
                popoverTarget={id}
                aria-label={label + ' 도움말'}
            >
                ?
            </button>
            <span id={id} popover="auto" role="note" onToggle={place}>
                {children}
                {link && <Link to={link[0]}>{link[1]}</Link>}
            </span>
        </span>
    );
}
