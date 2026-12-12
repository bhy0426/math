import { publicWordPressMedia } from '../wordpress-media.mjs';
import apiFetch from '@wordpress/api-fetch';
import { wordpressRequest } from '../wordpress';

const maxImageMiB = 10;
const imageFormats = [
    { label: 'JPG', mime: 'image/jpeg', extensions: ['jpg', 'jpeg'] },
    { label: 'PNG', mime: 'image/png', extensions: ['png'] },
    { label: 'WebP', mime: 'image/webp', extensions: ['webp'] },
    { label: 'GIF', mime: 'image/gif', extensions: ['gif'] },
];

export const imageUploadSettings = {
    maxUploadFileSize: maxImageMiB * 1024 * 1024,
    allowedMimeTypes: Object.fromEntries(
        imageFormats.flatMap(({ mime, extensions }) =>
            extensions.map((extension) => [extension, mime]),
        ),
    ),
};

// WordPress 기본 사진 도구가 기존 REST API를 사용하도록 연결한다. nonce는 같은 사이트에만 보낸다.
export function configurePageMedia(session) {
    const middleware = (options, next) => {
        const url = new URL(options.url || '/wp-json' + options.path, window.location.origin);
        if (url.origin !== window.location.origin || !url.pathname.startsWith('/wp-json/wp/v2/'))
            return Promise.reject(new Error('이 사이트의 WordPress 미디어만 사용할 수 있습니다.'));
        return next({
            ...options,
            path: undefined,
            url: url.href,
            credentials: 'same-origin',
            headers: { ...options.headers, 'X-WP-Nonce': session.nonce },
        });
    };
    apiFetch.use(middleware);
    return () => apiFetch.unregister(middleware);
}

export async function uploadPageMedia(session, file) {
    if (
        !imageFormats.some(({ mime }) => mime === file.type) ||
        file.size > imageUploadSettings.maxUploadFileSize
    ) {
        const labels = imageFormats.map(({ label }) => label).join('·');
        throw new Error(`${labels} 이미지(${maxImageMiB}MB 이하)를 선택해 주세요.`);
    }
    const body = new FormData();
    body.append('file', file);
    const media = await wordpressRequest('/wp-json/wp/v2/media', session.nonce, {
        method: 'POST',
        body,
    });
    return toEditorMedia(media);
}

export async function listPageImages(page, signal) {
    const images = await apiFetch({
        path: `/wp/v2/media?media_type=image&per_page=20&page=${page}&_fields=id,source_url,alt_text,caption,title,mime_type,media_details,link`,
        signal,
    });
    return images.filter((image) => image.source_url).map(toEditorMedia);
}

function toEditorMedia(media) {
    return {
        ...media,
        url: publicWordPressMedia(media.source_url),
        alt: media.alt_text || '',
        caption: media.caption?.raw || media.caption?.rendered || '',
        title: media.title?.raw || media.title?.rendered || '',
        type: 'image',
        mime: media.mime_type,
        sizes: Object.fromEntries(
            Object.entries(media.media_details?.sizes || {}).map(([key, value]) => [
                key,
                { ...value, url: publicWordPressMedia(value.source_url || media.source_url) },
            ]),
        ),
    };
}
