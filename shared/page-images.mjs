// React 편집기와 Express 업로드 검사가 같은 용량과 사진 형식을 사용한다.
export const maxImageMiB = 10;
export const maxImageBytes = maxImageMiB * 1024 * 1024;
export const imageMimeTypes = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
};

// NAS 내부에서 저장된 미디어 주소는 브라우저에서 같은 사이트 경로로 연다.
export function normalizeLegacyImageUrls(value) {
    return value.replace(
        /https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/wp-content\/uploads\//gi,
        '/wp-content/uploads/',
    );
}
