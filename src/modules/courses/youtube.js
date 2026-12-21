// 유튜브 링크에서 영상 ID만 꺼내 저장한다. 유튜브 API와 API 키는 쓰지 않는다.
const { fail } = require('../../shared/helpers');

const youtubeHosts = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];
const idFolders = ['embed', 'shorts', 'live']; // 예: youtube.com/shorts/영상ID

// 빈 값은 '링크 없음'(null)으로 처리한다.
function parseYoutubeUrl(value) {
    if (value === undefined || value === null || value === '') return null;
    const id = typeof value === 'string' ? findVideoId(value.trim()) : null;
    // 유튜브 영상 ID는 영문·숫자·밑줄·하이픈 11자다.
    if (!/^[A-Za-z0-9_-]{11}$/.test(id || ''))
        fail(400, '유튜브 영상 링크를 확인하세요. 예: https://youtu.be/영상ID');
    return id;
}

function findVideoId(text) {
    let url;
    try {
        // https:// 없이 붙여 넣은 링크도 받는다.
        url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    } catch {
        return null;
    }
    const [first, second] = url.pathname.split('/').filter(Boolean);
    if (url.hostname === 'youtu.be') return first;
    if (!youtubeHosts.includes(url.hostname)) return null;
    if (first === 'watch') return url.searchParams.get('v');
    if (idFolders.includes(first)) return second;
    return null;
}

// rel=0: 끝난 뒤 같은 채널 영상만 추천, playsinline=1: 휴대전화에서 화면 안에서 재생
// enablejsapi=1: 화면에서 재생기에 영상 길이를 물어볼 수 있게 허용(API 키 필요 없음)
function youtubeEmbedUrl(id) {
    return `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1&enablejsapi=1`;
}

module.exports = { parseYoutubeUrl, youtubeEmbedUrl };
