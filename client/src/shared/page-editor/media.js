import { api } from '../api.js';

const maxImageMiB = 10;
const formats = {
    'image/jpeg': ['jpg', 'jpeg'],
    'image/png': ['png'],
    'image/webp': ['webp'],
    'image/gif': ['gif'],
};

export const imageUploadSettings = {
    maxUploadFileSize: maxImageMiB * 1024 * 1024,
    allowedMimeTypes: Object.fromEntries(
        Object.entries(formats).flatMap(([mime, extensions]) =>
            extensions.map((ext) => [ext, mime]),
        ),
    ),
};

export async function uploadPageMedia(file, { alt = '', caption = '' } = {}) {
    if (!Object.hasOwn(formats, file.type) || file.size > imageUploadSettings.maxUploadFileSize)
        throw new Error(`JPG·PNG·WebP·GIF 이미지(${maxImageMiB}MB 이하)를 선택해 주세요.`);
    const body = new FormData();
    body.append('title', file.name.replace(/\.[^.]+$/, '').slice(0, 255));
    body.append('alt', alt);
    body.append('caption', caption);
    body.append('file', file);
    return api('POST', '/pages/media', body);
}

export function listPageImages(page, signal) {
    return api('GET', '/pages/media?page=' + page, undefined, { signal });
}

// 구텐베르크의 기본 사진 블록이 선택된 사진의 크기를 조회할 때 Express 보관함을 사용한다.
// 이 함수는 편집기 내부 요청을 처리하며 WordPress 서버로 요청을 전달하지 않는다.
export async function gutenbergMediaRequest(options) {
    const url = new URL(options.path || options.url, window.location.origin);
    const method = options.method || 'GET';
    let result;
    if (url.origin !== window.location.origin)
        throw new Error('이 사이트의 편집기 미디어만 사용할 수 있습니다.');
    if (method === 'OPTIONS') {
        result = {};
    } else if (method === 'GET' && url.pathname === '/wp/v2/types') {
        result = { attachment: { name: '사진', rest_base: 'media' } };
    } else {
        const match = /^\/wp\/v2\/media\/(\d+)$/.exec(url.pathname);
        if (!match || method !== 'GET')
            throw new Error('이 편집기에서 지원하지 않는 미디어 요청입니다.');
        const { images } = await api('GET', '/pages/media?id=' + match[1], undefined, {
            signal: options.signal,
        });
        const image = images[0];
        if (!image) throw Object.assign(new Error('사진을 찾을 수 없습니다.'), { status: 404 });
        result = {
            id: image.id,
            source_url: image.url,
            alt_text: image.alt,
            caption: { raw: image.caption, rendered: image.caption },
            title: { raw: image.title, rendered: image.title },
            media_type: 'image',
            mime_type: image.mime,
            media_details: {
                width: image.width,
                height: image.height,
                sizes: Object.fromEntries(
                    Object.entries(image.sizes || {}).map(([key, size]) => [
                        key,
                        { ...size, source_url: size.url },
                    ]),
                ),
            },
        };
    }
    return options.parse === false ? Response.json(result, { headers: { Allow: 'GET' } }) : result;
}
