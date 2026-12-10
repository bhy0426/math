import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

// 공개 본문과 편집 모두 기존 WordPress API를 사용한다.
// 공개된 페이지만 응답에 포함되므로 초안·비공개 페이지는 화면에 나오지 않는다.
const cache = new Map();

async function fetchPage(slug) {
    const response = await fetch(
        `/wp-json/wp/v2/pages?slug=${encodeURIComponent(slug)}&_fields=title,content`,
        { credentials: 'omit', cache: 'no-store' },
    );
    if (!response.ok) throw new Error('WordPress 페이지를 불러오지 못했습니다.');
    const [page] = await response.json();
    if (!page) return null;
    return {
        title: decodeHtml(page.title.rendered),
        html: page.content.rendered.replaceAll(
            'http://127.0.0.1:4001/wp-content/uploads/',
            '/wp-content/uploads/',
        ),
    };
}

function decodeHtml(text) {
    const element = document.createElement('textarea');
    element.innerHTML = text;
    return element.value;
}

// { status: 'loading' | 'ready' | 'missing' | 'error', page }
// 이전에 받은 내용이 있으면 먼저 보여 주고 최신 내용으로 바꾼다.
export function useWordPressPage(slug, version = 0) {
    const [state, setState] = useState(() =>
        cache.has(slug) ? { slug, ...cache.get(slug) } : { slug, status: 'loading' },
    );
    useEffect(() => {
        if (!slug) return;
        let active = true;
        fetchPage(slug).then(
            (page) => {
                const next = page ? { status: 'ready', page } : { status: 'missing' };
                cache.set(slug, next);
                if (active) setState({ slug, ...next });
            },
            () => {
                if (active && !cache.has(slug)) setState({ slug, status: 'error' });
            },
        );
        return () => {
            active = false;
        };
    }, [slug, version]);
    if (!slug) return { status: 'missing' };
    return state.slug === slug ? state : { status: 'loading' };
}

// 페이지 본문 HTML. 사이트 안 링크는 React 화면 이동으로 처리한다.
// 본문은 WordPress 관리자(편집 권한자)가 작성한 내용만 표시한다.
export function WordPressContent({ html }) {
    const navigate = useNavigate();
    function onClick(event) {
        const link = event.target.closest('a');
        if (!link || link.target || event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const url = new URL(link.href, window.location.href);
        if (url.origin !== window.location.origin || /^\/wp-/.test(url.pathname)) return;
        event.preventDefault();
        navigate(url.pathname + url.search + url.hash);
    }
    return (
        <div className="wp-content" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />
    );
}

// 관리자 권한/쿠키는 기존 WordPress SSO가, 저장 권한은 WordPress REST가 검사한다.
export async function wordpressRequest(path, nonce, options = {}) {
    const response = await fetch(path, {
        ...options,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { ...(nonce ? { 'X-WP-Nonce': nonce } : {}), ...options.headers },
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
        throw new Error(
            result?.message || '페이지를 처리하지 못했습니다. 로그인 상태를 확인해 주세요.',
        );
    }
    return result;
}

export async function openPageEditor(slug) {
    const info = await wordpressRequest(
        '/wp-admin/admin-ajax.php?action=mathsite_admin_bar&slug=' + encodeURIComponent(slug),
    );
    if (!info.pageId || !info.restNonce) throw new Error('이 페이지를 편집할 권한이 없습니다.');
    const page = await wordpressRequest(
        '/wp-json/wp/v2/pages/' + info.pageId + '?context=edit',
        info.restNonce,
    );
    if (
        typeof page.title?.raw !== 'string' ||
        typeof page.content?.raw !== 'string' ||
        !/^[a-f0-9]{64}$/.test(page.mathsite_revision || '')
    ) {
        throw new Error('페이지 편집 연결 설정을 확인해 주세요. 원본 내용은 변경하지 않았습니다.');
    }
    return { page, nonce: info.restNonce };
}

export async function savePageEditor(session, title, content) {
    return wordpressRequest('/wp-json/wp/v2/pages/' + session.page.id, session.nonce, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            title,
            content,
            status: 'publish',
            mathsite_revision: session.page.mathsite_revision,
        }),
    });
}
