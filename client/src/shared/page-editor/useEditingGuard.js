import { useRef, useEffect } from 'react';
import { useBlocker } from 'react-router-dom';

// 본문과 홈 영역 편집 중 이동·새로고침·로그아웃 시 같은 보호 규칙을 적용한다.
export default function useEditingGuard(changed, busy) {
    const busyRef = useRef(busy);
    busyRef.current = busy;
    const dirty = useRef(false);
    dirty.current = changed || busy;
    const blocker = useBlocker(() => dirty.current);
    useEffect(() => {
        if (blocker.state !== 'blocked') return;
        if (
            !busyRef.current &&
            window.confirm('저장하지 않은 편집 내용이 있습니다. 페이지를 나갈까요?')
        )
            blocker.proceed();
        else blocker.reset();
    }, [blocker]);
    useEffect(() => {
        function beforeUnload(event) {
            if (!dirty.current) return;
            event.preventDefault();
            event.returnValue = '';
        }
        function beforeLink(event) {
            const link = event.target.closest('[data-leaves-page],a[href]');
            if (
                !link ||
                link.closest('.page-editor-canvas,.page-editor-tools,.page-editor-inspector')
            )
                return;
            if (
                link.matches('a') &&
                link.origin === window.location.origin &&
                !/^\/(?:api\/|wp-)/.test(link.pathname)
            )
                return;
            if (
                dirty.current &&
                (busyRef.current ||
                    !window.confirm('저장하지 않은 편집 내용이 있습니다. 페이지를 나갈까요?'))
            ) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
        window.addEventListener('beforeunload', beforeUnload);
        document.addEventListener('click', beforeLink, true);
        return () => {
            window.removeEventListener('beforeunload', beforeUnload);
            document.removeEventListener('click', beforeLink, true);
        };
    }, []);

    return dirty;
}
