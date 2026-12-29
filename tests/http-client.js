// 실제 HTTP 요청용 쿠키 보관함. OAuth 리다이렉트는 자동으로 따라가지 않는다.
function client(baseUrl) {
    let cookie = '';
    return async (method, url, body, extraHeaders = {}) => {
        const multipart = body instanceof FormData;
        // Buffer는 영상 조각처럼 바이트 그대로 보낸다.
        const raw = body instanceof Uint8Array;
        const path = url === '/' || /^\/auth\/(kakao|google)/.test(url) ? url : '/api' + url;
        const response = await fetch(baseUrl() + path, {
            method,
            redirect: 'manual',
            headers: {
                ...(cookie ? { Cookie: cookie } : {}),
                ...(raw ? { 'Content-Type': 'application/octet-stream' } : {}),
                ...(!multipart && !raw && body !== undefined
                    ? { 'Content-Type': 'application/json' }
                    : {}),
                ...extraHeaders,
            },
            ...(body === undefined ? {} : { body: multipart || raw ? body : JSON.stringify(body) }),
            signal: AbortSignal.timeout(5000),
        });
        const cookies = response.headers.getSetCookie();
        if (cookies.length) cookie = cookies[cookies.length - 1].split(';')[0];
        const bytes = Buffer.from(await response.arrayBuffer());
        const json = response.headers.get('content-type')?.includes('application/json')
            ? JSON.parse(bytes.toString())
            : null;
        return { status: response.status, headers: response.headers, json, bytes };
    };
}

// 테스트 시드의 관리자 계정과 승격된 회원만 관리 로그인 경로를 사용한다.
function loginPath(identifier, promoted = false) {
    return promoted || ['admin', 'admin@mathsite.local'].includes(identifier)
        ? '/auth/admin/login'
        : '/auth/login';
}

module.exports = { client, loginPath };
