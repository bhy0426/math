import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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

export function PageContent({ html }) {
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
    return (
        <div className="wp-content" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
    );
}
