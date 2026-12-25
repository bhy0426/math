import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import CanvasView from './canvas-editor/CanvasView';
import { validateCanvasBoxes } from '../../../shared/page-canvas.mjs';
import { api } from './api';

// 공개 API는 게시된 제목과 공개용 HTML만 반환한다. 초안은 기존 화면을 그대로 보여 준다.
export function usePageContent(slug, version) {
    const [result, setResult] = useState(null);
    useEffect(() => {
        if (!slug) return;
        const controller = new AbortController();
        api('GET', '/pages/' + encodeURIComponent(slug), undefined, { signal: controller.signal })
            .then((page) => {
                if (!controller.signal.aborted) setResult({ slug, status: 'ready', page });
            })
            .catch((error) => {
                if (!controller.signal.aborted)
                    setResult({ slug, status: error.status === 404 ? 'missing' : 'error' });
            });
        return () => controller.abort();
    }, [slug, version]);
    if (!slug) return { status: 'missing' };
    return result?.slug === slug ? result : { status: 'loading' };
}

// 서버가 정제한 본문은 그대로 두고, 자유 배치 영역에만 공통 뷰어를 연결한다.
export function PageHtml({ html, preview = false, ...props }) {
    const body = useRef(null);
    const markup = useMemo(() => ({ __html: html }), [html]);
    const [slots, setSlots] = useState([]);
    useLayoutEffect(() => {
        const next = [];
        for (const node of body.current.querySelectorAll('[data-mathsite-canvas]')) {
            try {
                const data = JSON.parse(decodeURIComponent(node.dataset.mathsiteCanvas));
                next.push({ node, boxes: validateCanvasBoxes(data) });
            } catch {
                node.textContent = '이 영역을 표시할 수 없습니다.';
            }
        }
        setSlots(next);
    }, [html]);
    return (
        <>
            <div {...props} ref={body} dangerouslySetInnerHTML={markup} />
            {slots.map(({ node, boxes }, index) =>
                createPortal(<CanvasView boxes={boxes} preview={preview} />, node, String(index)),
            )}
        </>
    );
}

export function PageContent({ html, className = '' }) {
    const navigate = useNavigate();
    function onClick(event) {
        const link = event.target.closest('a[href]');
        if (
            !link ||
            link.target ||
            link.hasAttribute('download') ||
            event.defaultPrevented ||
            event.button !== 0
        )
            return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const url = new URL(link.href, window.location.href);
        if (url.origin !== window.location.origin || /^\/(?:api\/|wp-)/.test(url.pathname)) return;
        event.preventDefault();
        navigate(url.pathname + url.search + url.hash);
    }
    return <PageHtml className={('page-body ' + className).trim()} onClick={onClick} html={html} />;
}
