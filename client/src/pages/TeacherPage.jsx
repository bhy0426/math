import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../shared/components';
import { useResource } from '../shared/hooks';
import { useGalleryHandler } from '../shared/canvas-editor/GalleryActions';
import BookCover from '../shared/BookCover';
import { defaultTeacherProfile } from '../../../shared/teacher-profile.mjs';
import seated from '../assets/site/jeong-4.webp';
import formal from '../assets/site/jeong-1.webp';
import casual from '../assets/site/jeong-3.webp';
import cheer from '../assets/site/jeong-2.webp';
import './teacher.css';

// 세로 원본에서 머리 위에 남길 여백이 사진마다 다르다.
const originals = {
    'jeong-4': { src: seated, offset: '-15%' },
    'jeong-1': { src: formal, offset: '-15%' },
    'jeong-3': { src: casual, offset: '-18%' },
    'jeong-2': { src: cheer, offset: '-23%' },
};
const TeacherProfileEditor = lazy(() => import('./TeacherProfileEditor'));
const number = (value) => String(value).padStart(2, '0');

function Portraits({ photos }) {
    const [index, setIndex] = useState(0);
    useGalleryHandler(move);
    const photo = photos[index];
    const original = originals[photo.image];
    function move(step) {
        setIndex((current) => (current + step + photos.length) % photos.length);
    }
    return (
        <div
            className="teacher-portrait"

            role="group"
            aria-label="강사 사진"
        >
            <div className="portrait-layer" data-piece={'portrait-' + index}>
                <img
                    key={index}
                    src={original?.src ?? photo.image}
                    alt={photo.alt}
                    style={{ '--crop': original?.offset }}
                    className={original ? undefined : 'custom-portrait'}
                />
            </div>
            {photos.length > 1 && (
                <div className="photo-controls">
                    <button
                        type="button"
                        data-piece="photo-previous"
                        data-gallery-step="previous"
                        aria-label="이전 사진"
                        onClick={() => move(-1)}
                    >
                        이전
                    </button>
                    <span
                        data-piece="photo-count"
                        data-live=""
                        aria-live="polite"
                        aria-atomic="true"
                    >
                        <b>{number(index + 1)}</b> / {number(photos.length)}
                    </span>
                    <button
                        type="button"
                        data-piece="photo-next"
                        data-gallery-step="next"
                        aria-label="다음 사진"
                        onClick={() => move(1)}
                    >
                        다음
                    </button>
                </div>
            )}
        </div>
    );
}

function Curriculum({ profile, parts }) {
    const { curriculum, curriculumTitle, linkLabel, linkUrl } = profile;
    const [selected, setSelected] = useState(0);
    const current = {
        title: parts?.['lesson-title-' + selected]?.text ?? curriculum[selected].title,
        topic: parts?.['lesson-topic-' + selected]?.text ?? curriculum[selected].topic,
    };
    return (
        <section className="teacher-course" aria-labelledby="curriculum-title">
            <div className="curriculum-heading">
                <h2 data-piece="curriculum-heading" id="curriculum-title">
                    {curriculumTitle}
                </h2>
                {linkUrl && (
                    <a data-piece="curriculum-link" href={linkUrl} target="_blank" rel="noreferrer">
                        {linkLabel}
                    </a>
                )}
            </div>
            <div className="curriculum-shelf">
                <BookCover editable title={current.title} index={selected} />
                <div className="current-course" aria-hidden="true">
                    <small data-live="" data-piece="current-number">
                        {number(selected + 1)} · {current.topic}
                    </small>
                    <strong data-live="" data-piece="current-title">
                        {current.title}
                    </strong>
                </div>
            </div>
            <div className="curriculum-lessons">
                {curriculum.map(({ title, topic, description }, i) => (
                    <details
                        key={i}
                        name="curriculum"
                        onToggle={(event) => {
                            if (event.currentTarget.open) setSelected(i);
                        }}
                    >
                        <summary>
                            <span data-live="" data-piece={'lesson-number-' + i}>
                                {number(i + 1)}
                            </span>
                            <strong data-piece={'lesson-title-' + i}>{title}</strong>
                            <small data-piece={'lesson-topic-' + i}>{topic}</small>
                        </summary>
                        <p data-piece={'lesson-description-' + i}>{description}</p>
                    </details>
                ))}
            </div>
        </section>
    );
}

function Slogan({ slogan, highlight }) {
    const end = slogan.endsWith('!') && !highlight.endsWith('!') ? '!' : '';
    const line = end ? slogan.slice(0, -1) : slogan;
    const start = highlight ? line.indexOf(highlight) : -1;
    return (
        <p data-piece="slogan">
            {start < 0 ? (
                line
            ) : (
                <>
                    {line.slice(0, start)}
                    <em>{highlight}</em>
                    {line.slice(start + highlight.length)}
                </>
            )}
            {end && <b>{end}</b>}
        </p>
    );
}

function Introduction({ profile }) {
    return (
        <section className="teacher-hero" aria-labelledby="teacher-name">
            <Portraits photos={profile.photos} />
            <div className="teacher-copy">
                <div className="teacher-subject">
                    <strong data-piece="subject">{profile.subject}</strong>{' '}
                    <span data-piece="grade">{profile.grade}</span>
                </div>
                <h1 id="teacher-name">
                    <span data-piece="name">{profile.name}</span>{' '}
                    <span data-piece="honorific">선생님</span>
                </h1>
                <Slogan slogan={profile.slogan} highlight={profile.highlight} />
                <div className="teacher-links">
                    <Link data-piece="courses" to="/courses">
                        강좌 보기
                    </Link>
                    <Link data-piece="questions" to="/info/qna">
                        질문하기
                    </Link>
                </div>
            </div>
        </section>
    );
}

export default function TeacherPage() {
    const { data, error, reload } = useResource('/pages/teacher-profile');
    const [message, setMessage] = useState('');
    const name = data?.profile.name ?? defaultTeacherProfile.name;

    return (
        <Page
            slug="teacher"
            title="수업 안내"
            documentTitle={name + ' 선생님 · 강사 소개'}
            regions={{
                profile: ({ active, replace, onClose }) => (
                    <>
                        {error && <p role="alert">{error}</p>}
                        {!active && message && <p role="status">{message}</p>}
                        {data &&
                            (replace ? (
                                <div className="teacher-gallery">
                                    <Portraits key={data.revision} photos={data.profile.photos} />
                                </div>
                            ) : (
                                <Introduction key={data.revision} profile={data.profile} />
                            ))}
                        {active && (
                            <Suspense
                                fallback={<p role="status">강사 소개 편집기를 불러오는 중…</p>}
                            >
                                <TeacherProfileEditor
                                    originals={originals}
                                    onClose={() => {
                                        setMessage('');
                                        onClose();
                                    }}
                                    onSaved={() => {
                                        setMessage('강사 소개를 저장했습니다.');
                                        reload();
                                        onClose();
                                    }}
                                />
                            </Suspense>
                        )}
                    </>
                ),
                curriculum:
                    data &&
                    (({ item }) => (
                        <Curriculum
                            key={data.revision}
                            profile={data.profile}
                            parts={item.canvas?.parts}
                        />
                    )),
            }}
        />
    );
}
