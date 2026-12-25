import { useEffect, useState } from 'react';
import { api } from './api.js';
import { imageMimeTypes, maxImageBytes, maxImageMiB } from '../../../shared/page-images.mjs';

export const imageUploadSettings = {
    maxUploadFileSize: maxImageBytes,
    allowedMimeTypes: { ...imageMimeTypes, jpeg: imageMimeTypes.jpg },
};

export async function uploadPageMedia(file, { alt = '', caption = '' } = {}) {
    if (!Object.values(imageMimeTypes).includes(file.type) || file.size > maxImageBytes)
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

// 0은 보관함 닫힘. 페이지를 바꾸거나 닫으면 이전 요청을 취소한다.
export function useImageLibrary() {
    const [page, setPage] = useState(0);
    const [result, setResult] = useState(null);

    function changePage(next) {
        if (page === next) return;
        setResult(null);
        setPage(next);
    }

    useEffect(() => {
        if (!page) return;
        const request = new AbortController();
        listPageImages(page, request.signal).then(
            (data) => !request.signal.aborted && setResult(data),
            (error) => !request.signal.aborted && setResult({ error: error.message }),
        );
        return () => request.abort();
    }, [page]);

    return {
        page,
        changePage,
        loading: page > 0 && !result,
        images: result?.images,
        hasNext: result?.hasNext,
        error: result?.error,
    };
}
