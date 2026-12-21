// 서버에서 직접 영상을 보내는 기능(업로드·HLS 변환·원본 전송)을 켤지 정한다.
// 기본은 꺼짐이며 강의는 유튜브로 재생한다. 켜려면 .env에 STREAMING_ENABLED=true를 적는다.
function streamingEnabled() {
    return process.env.STREAMING_ENABLED === 'true';
}

module.exports = { streamingEnabled };
