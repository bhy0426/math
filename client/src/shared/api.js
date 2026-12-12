// 화면은 이 함수로만 기존 Express API를 호출한다.
export const sessionCheckEvent = 'mathsite:check-session';

export async function api(
    method,
    path,
    body,
    { signal, idempotencyKey, privateRequest = false } = {},
) {
    const multipart = body instanceof FormData;
    const response = await fetch('/api' + path, {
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
