import { useState } from 'react';

// 유튜브가 제공하는 썸네일 주소를 그대로 쓴다. API 키가 필요 없고 서버에 저장하지도 않는다.
export default function LectureThumbnail({ youtubeId }) {
    const [failedId, setFailedId] = useState(null);

    // 없는 영상이면 유튜브가 오류 대신 너비 120px짜리 회색 그림을 보내기도 한다.
    function checkImage(event) {
        if (event.currentTarget.naturalWidth <= 120) setFailedId(youtubeId);
    }

    if (!youtubeId || failedId === youtubeId)
        return (
            <span className="lecture-thumbnail" aria-hidden="true">
                영상
            </span>
        );
    return (
        <img
            className="lecture-thumbnail"
            src={`https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg`}
            alt=""
            width="160"
            height="90"
            loading="lazy"
            onLoad={checkImage}
            onError={() => setFailedId(youtubeId)}
        />
    );
}
