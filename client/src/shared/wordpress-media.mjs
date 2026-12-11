// NAS 내부에서 저장된 미디어 주소는 브라우저에서 같은 사이트 경로로 연다.
export function publicWordPressMedia(value) {
    return value.replace(
        /https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/wp-content\/uploads\//gi,
        '/wp-content/uploads/',
    );
}
