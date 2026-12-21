import { useEffect, useRef } from 'react';

// 유튜브가 제공하는 재생기 제어 스크립트. API 키가 필요 없고 여러 번 불러도 한 번만 받는다.
let playerScript;
function loadPlayerScript() {
    playerScript ||= new Promise((resolve, reject) => {
        window.onYouTubeIframeAPIReady = () => resolve(window.YT);
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.onerror = () => {
            playerScript = null; // 다음에 강의를 열 때 다시 시도한다.
            reject(new Error('유튜브 재생기 스크립트를 불러오지 못했습니다.'));
        };
        document.head.append(script);
    });
    return playerScript;
}

// 유튜브는 어느 사이트에서 재생하는지(Referer) 확인한다. 주소가 없으면 오류 153이 난다.
// 이 사이트의 기본 설정은 주소를 숨기므로(no-referrer), 이 iframe에서만 사이트 주소를 보낸다.
export default function YoutubePlayer({ src, title, onDuration }) {
    const frame = useRef(null);

    // 재생기가 준비되면 영상 길이(초)를 물어본다. 실패해도 영상 재생에는 영향이 없다.
    useEffect(() => {
        let active = true;
        function readDuration(event) {
            const seconds = event.target.getDuration();
            // 준비 직후 길이를 모르면 0이 온다. 재생을 시작할 때 다시 확인한다.
            if (active && seconds > 0) onDuration(seconds);
        }
        loadPlayerScript().then(
            (YT) => {
                if (!active) return;
                new YT.Player(frame.current, {
                    events: { onReady: readDuration, onStateChange: readDuration },
                });
            },
            () => {},
        );
        return () => {
            active = false;
        };
    }, [src, onDuration]);

    return (
        <iframe
            ref={frame}
            src={src}
            title={title}
            referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
        />
    );
}
