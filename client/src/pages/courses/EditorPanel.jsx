import { useEffect, useRef } from 'react';

// 기존 관리 화면은 접이식으로, 바로 등록할 때는 같은 입력 폼을 대화상자로 연다.
export default function EditorPanel({ label, title, busy, onClose, children }) {
    const dialog = useRef(null);
    useEffect(() => {
        const node = dialog.current;
        if (!node) return;
        node.showModal();
        return () => node.close();
    }, []);
    if (!onClose)
        return (
            <details className="course-editor">
                <summary>{label}</summary>
                {children}
            </details>
        );
    return (
        <dialog
            ref={dialog}
            className="course-editor course-register"
            aria-labelledby="register-title"
            onCancel={(event) => {
                event.preventDefault();
                if (!busy) onClose();
            }}
        >
            <header>
                <h2 id="register-title">{title}</h2>
                <button type="button" className="btn" disabled={busy} onClick={onClose}>
                    닫기
                </button>
            </header>
            {children}
        </dialog>
    );
}
