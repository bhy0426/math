import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../shared/api';
import { useAuth } from '../../shared/auth';
import { Page } from '../../shared/components';
import YoutubePlayer from './YoutubePlayer';
import './courses.css';

// 자체 스트리밍 재생기(hls.js)는 크기가 커서 필요한 강의에서만 불러온다.
const VideoPlayer = lazy(() => import('../streaming/VideoPlayer'));

// 233초 → '03:53', 1시간이 넘으면 '01:02:03'
function durationText(duration) {
    const total = Math.round(duration);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const parts = hours ? [hours, minutes, seconds] : [minutes, seconds];
    return parts.map((part) => String(part).padStart(2, '0')).join(':');
}

export default function LecturePage() {
    const { courseId, lectureId } = useParams();
    const { user } = useAuth();
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [duration, setDuration] = useState(0); // 영상 길이(초). 재생기가 알려 준다.
    useEffect(() => {
        let active = true;
        setResult(null);
        setError('');
        setDuration(0);
        api('POST', `/courses/${courseId}/lectures/${lectureId}/playback`).then(
            (data) => active && setResult(data),
            (error) => active && setError(error.message),
        );
        return () => {
            active = false;
        };
    }, [courseId, lectureId, user.id, user.canManage]);
    return (
        <Page title="강의 시청" slug="lecture" className="page--lecture" message={error}>
            <Link className="course-return" to={`/courses/${courseId}`}>
                강좌로 돌아가기
            </Link>
            {result && (
                <>
                    <section className="lecture-information">
                        <h3>
                            {result.lecture.position && <small>{result.lecture.position}강</small>}
                            {result.lecture.title}
                        </h3>
                        {duration > 0 && (
                            <p className="lecture-duration">재생 시간 {durationText(duration)}</p>
                        )}
                    </section>
                    <section className="video-stage" aria-label="강의 영상">
                        {result.format === 'youtube' ? (
                            <YoutubePlayer
                                key={result.playbackUrl}
                                src={result.playbackUrl}
                                title={result.lecture.title}
                                onDuration={setDuration}
                            />
                        ) : (
                            <Suspense fallback={<p>불러오는 중…</p>}>
                                <VideoPlayer
                                    key={result.playbackUrl}
                                    src={result.playbackUrl}
                                    format={result.format}
                                    onError={setError}
                                    onDuration={setDuration}
                                />
                            </Suspense>
                        )}
                    </section>
                    {result.lecture.description && (
                        <p className="lecture-description">{result.lecture.description}</p>
                    )}
                </>
            )}
        </Page>
    );
}
