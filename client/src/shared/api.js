// 화면은 이 함수로만 기존 Express API를 호출한다.
export const sessionCheckEvent = 'mathsite:check-session';

export async function api(
    method,
    path,
    body,
    { signal, idempotencyKey, privateRequest = false } = {},
) {
    const multipart = body instanceof FormData;
    // 소셜 인증은 콜백과 동일한 /auth 아래에서 가입 상태와 신청도 처리한다.
    const url = /^\/auth\/(kakao|google)\//.test(path) ? path : '/api' + path;
    const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        signal,
        ...(privateRequest
            ? { mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer' }
            : {}),
        ...(privateRequest || path === '/auth/status' ? { cache: 'no-store' } : {}),
        headers: {
            ...(body !== undefined && !multipart ? { 'Content-Type': 'application/json' } : {}),
            ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        },
        ...(body === undefined ? {} : { body: multipart ? body : JSON.stringify(body) }),
    });
    if (response.status === 401 && !path.startsWith('/auth/')) {
        window.dispatchEvent(new Event(sessionCheckEvent));
    }
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.message || '요청에 실패했습니다.');
        error.status = response.status;
        if (method === 'GET' && response.status === 503) {
            const seconds = Number(response.headers?.get('Retry-After'));
            if (Number.isInteger(seconds) && seconds > 0) error.retryAfterMs = seconds * 1000;
        }
        throw error;
    }
    return data;
}
