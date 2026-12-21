// 큰 영상을 서버가 정해 준 크기(50MiB)로 잘라 순서대로 올린다.
// Cloudflare가 요청 하나를 100MB까지만 받기 때문에 영상 전체를 한 번에 보내지 않는다.
import { api } from '../../shared/api';

const tryCount = 3; // 조각 하나당 최대 시도 횟수

async function sendChunk(url, piece) {
    const response = await fetch('/api' + url, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: piece,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(data.message || '영상 조각 업로드에 실패했습니다.');
        error.status = response.status;
        throw error;
    }
    return data;
}

// 네트워크 끊김(status 없음), 동시 저장 중(409), 서버 오류(5xx)만 다시 시도한다.
function canRetry(error) {
    return !error.status || error.status === 409 || error.status >= 500;
}

// 다 올리면 uploadId를 돌려준다. 강의 등록·수정 요청에 이 값을 함께 보낸다.
export async function uploadInChunks(lecturesPath, file, onProgress) {
    const { uploadId, chunkSize, chunkCount } = await api('POST', lecturesPath + '/uploads', {
        filename: file.name,
        size: file.size,
    });
    try {
        for (let index = 0; index < chunkCount; index += 1) {
            const piece = file.slice(index * chunkSize, (index + 1) * chunkSize);
            const url = `${lecturesPath}/uploads/${uploadId}/chunks/${index}`;
            for (let attempt = 1; ; attempt += 1) {
                try {
                    await sendChunk(url, piece);
                    break;
                } catch (error) {
                    if (!canRetry(error) || attempt === tryCount) throw error;
                    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
                }
            }
            onProgress(Math.round(((index + 1) / chunkCount) * 100));
        }
        return uploadId;
    } catch (error) {
        // 실패한 업로드의 조각은 서버에서 바로 지운다. 지우기에 실패해도 24시간 뒤 자동으로 정리된다.
        api('DELETE', `${lecturesPath}/uploads/${uploadId}`).catch(() => {});
        throw error;
    }
}
