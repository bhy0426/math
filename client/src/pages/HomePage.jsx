import { lazy, Suspense, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { defaultSections } from '../../../shared/home-sections.mjs';
import { useAuth } from '../shared/auth';
import { AdminEditButton, EditRegion, Page, canEditPage } from '../shared/components';
import { useResource } from '../shared/hooks';
import school from '../assets/site/school.svg';
import play from '../assets/site/play.svg';
import question from '../assets/site/qna.svg';
import news from '../assets/site/news.svg';
import Banner from './home/Banner';
import './home.css';

const SectionEditor = lazy(() => import('./home/SectionEditor'));
const icons = { '/info': school, '/courses': play, '/info#qna': question, '/boards': news };
const labels = {
    banners: '배너',
    shortcuts: '바로가기',
    courses: '강좌 목록',
    boards: '공지 목록',
};

export default function HomePage() {
    const { user } = useAuth();
    const { data, error, reload } = useResource('/pages/home-sections');
    const [saved, setSaved] = useState(null);
    const [draft, setDraft] = useState(null);
    const [editingBody, setEditingBody] = useState(false);
    const [slide, setSlide] = useState(0);
    const [previewSlide, setPreviewSlide] = useState(null);
    const preview = previewSlide !== null;
    const { hash } = useLocation();
    const [notice, setNotice] = useState('');
    const current = saved ?? data;
    const sections = draft?.sections ?? current?.sections ?? defaultSections;
    const editable = canEditPage(user) && !editingBody;

    function editTools(area, label) {
        if (!editable || !current || draft) return null;
        return {
            label,
            action: (
                <AdminEditButton
                    className="section-edit"
                    onClick={() => {
                        setNotice('');
                        setDraft({ area, sections });
                    }}
                >
                    {labels[area]} 수정
                </AdminEditButton>
            ),
        };
    }

    function editor(area) {
        if (draft?.area !== area || !editable) return null;
        return (
            <Suspense fallback={<p role="status">편집 도구를 불러오는 중…</p>}>
                <SectionEditor
                    area={area}
                    label={labels[area]}
                    original={current}
                    sections={sections}
                    onChange={(next) => setDraft({ area, sections: next })}
                    slide={slide % sections.banners.length}
                    setSlide={setSlide}
                    previewSlide={previewSlide}
                    setPreviewSlide={setPreviewSlide}
                    onClose={(result) => {
                        if (result) {
                            setSaved(result);
                            setNotice(labels[area] + ' 변경 사항을 저장했습니다.');
                        }
                        if (area === 'banners' && !result) setSlide(0);
                        setPreviewSlide(null);
                        setDraft(null);
                    }}
                />
            </Suspense>
        );
    }

    return (
        <>
            <div className="home">
                {editable && error && (
                    <p role="alert">
                        메인 설정을 불러오지 못했습니다. <button onClick={reload}>다시 시도</button>
                    </p>
                )}
                {notice && (
                    <p role="status" className="home-saved">
                        {notice}
                    </p>
                )}
                {(draft?.area !== 'banners' || preview || !editable) && (
                    <EditRegion
                        className="home-region"
                        {...editTools('banners', '슬라이드 · 글 · 사진 · 링크')}
                    >
                        <Banner
                            key={preview ? 'preview' : 'home'}
                            banners={sections.banners}
                            slide={previewSlide ?? slide}
                            setSlide={preview ? setPreviewSlide : setSlide}
                            preview={preview}
                            autoPlay={sections.autoPlay}
                            editing={Boolean(draft) || editingBody}
                        />
                    </EditRegion>
                )}
                {editor('banners')}
                <EditRegion
                    className="home-region"
                    {...editTools('shortcuts', '메뉴 이름 · 설명 · 순서')}
                >
                    <nav id="shortcuts" className="home-shortcuts" aria-label="바로가기">
                        {sections.shortcuts.map(({ to, label, text }) => (
                            <Link key={to} to={to}>
                                <img src={icons[to]} alt="" />
                                <span>
                                    <b>{label}</b>
                                    <small>{text}</small>
                                </span>
                            </Link>
                        ))}
                    </nav>
                </EditRegion>
                {editor('shortcuts')}
                {!user && (hash === '#courses' || hash === '#boards') && (
                    <p id={hash.slice(1)} className="home-login-note">
                        {hash === '#courses' ? '수강 가능 강좌' : '공지사항'} 목록은 로그인 후 볼 수
                        있습니다. <Link to="/login">로그인</Link>
                    </p>
                )}
                {user && (
                    <MemberLists
                        canManage={user.canManage}
                        sections={sections}
                        editTools={editTools}
                        editor={editor}
                    />
                )}
            </div>
            <div id="intro">
                <Page
                    title="MathSite"
                    slug="home"
                    className="home-intro"
                    editDisabled={Boolean(draft)}
                    onEditingChange={setEditingBody}
                    fallback={<p>관리자가 허용한 수학 강의를 온라인으로 학습할 수 있습니다.</p>}
                />
            </div>
        </>
    );
}

// 로그인한 계정에 허용된 결과만 기존 목록 API에서 받는다.
function MemberLists({ canManage, sections, editTools, editor }) {
    const courses = useResource('/courses?limit=' + sections.courses.limit);
    const boards = useResource('/boards?limit=' + sections.boards.limit);
    return (
        <div className="home-lists">
            <EditRegion
                as="section"
                id="courses"
                {...editTools('courses', '목록 제목 · 표시 개수')}
            >
                <ListHeading
                    title={
                        canManage && sections.courses.title === defaultSections.courses.title
                            ? '강좌 목록'
                            : sections.courses.title
                    }
                    to="/courses"
                />
                {editor('courses')}
                <div className="home-courses">
                    {courses.data?.courses.map((course) => (
                        <Link key={course.id} to={`/courses/${course.id}`}>
                            <span className="book-cover" aria-hidden="true">
                                <small>MathSite</small>
                                <b>{course.title}</b>
                            </span>
                            <span className="course-caption">
                                <small>
                                    {canManage && !course.is_published ? '비공개' : course.teacher}
                                </small>
                                <b>{course.title}</b>
                                <span>{course.description}</span>
                            </span>
                        </Link>
                    ))}
                    <ListMessage
                        error={courses.error}
                        items={courses.data?.courses}
                        empty="볼 수 있는 강좌가 없습니다."
                    />
                </div>
            </EditRegion>
            <EditRegion as="section" id="boards" {...editTools('boards', '목록 제목 · 표시 개수')}>
                <ListHeading title={sections.boards.title} to="/boards" />
                {editor('boards')}
                <div className="home-notices">
                    {boards.data?.boards.map((board) => (
                        <Link key={board.id} to={`/boards?boardId=${board.id}`}>
                            <span>{board.title}</span>
                            {board.is_pinned ? (
                                <strong>고정</strong>
                            ) : (
                                <span aria-hidden="true">→</span>
                            )}
                        </Link>
                    ))}
                    <ListMessage
                        error={boards.error}
                        items={boards.data?.boards}
                        empty="등록된 공지가 없습니다."
                    />
                </div>
            </EditRegion>
        </div>
    );
}

function ListHeading({ title, to }) {
    return (
        <div className="home-list-heading">
            <h2>{title}</h2>
            <Link to={to} aria-label={title + ' 전체보기'}>
                전체보기<span aria-hidden="true">+</span>
            </Link>
        </div>
    );
}

function ListMessage({ error, items, empty }) {
    if (items?.length) return null;
    return <p role="status">{error || (items ? empty : '불러오는 중…')}</p>;
}
