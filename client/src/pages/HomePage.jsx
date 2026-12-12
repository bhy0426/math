import { useState } from 'react';
import { Link } from 'react-router-dom';
import { defaultSections } from '../../../shared/home-sections.mjs';
import { useAuth } from '../shared/auth';
import { Page, canEditPage } from '../shared/components';
import { useResource } from '../shared/hooks';
import school from '../assets/site/school.svg';
import play from '../assets/site/play.svg';
import question from '../assets/site/qna.svg';
import news from '../assets/site/news.svg';
import Banner from './home/Banner';
import SectionEditor from './home/SectionEditor';
import './home.css';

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
    const [notice, setNotice] = useState('');
    const current = saved ?? data;
    const sections = draft?.sections ?? current?.sections ?? defaultSections;
    const editable = canEditPage(user) && !editingBody;

    function editButton(area) {
        if (!editable || !current || draft) return null;
        return (
            <button
                className="section-edit"
                onClick={() => {
                    setNotice('');
                    setDraft({ area, sections });
                }}
            >
                {labels[area]} 수정
            </button>
        );
    }

    function editor(area) {
        if (draft?.area !== area || !editable) return null;
        return (
            <SectionEditor
                area={area}
                label={labels[area]}
                original={current}
                sections={sections}
                onChange={(next) => setDraft({ area, sections: next })}
                slide={slide % sections.banners.length}
                setSlide={setSlide}
                onClose={(result) => {
                    if (result) {
                        setSaved(result);
                        setNotice(labels[area] + ' 변경 사항을 저장했습니다.');
                    }
                    if (area === 'banners' && !result) setSlide(0);
                    setDraft(null);
                }}
            />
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
                <div className="home-region">
                    <Banner
                        banners={sections.banners}
                        slide={slide}
                        setSlide={setSlide}
                        autoPlay={sections.autoPlay}
                        editing={Boolean(draft) || editingBody}
                    />
                    {editButton('banners')}
                </div>
                {editor('banners')}
                <div className="home-region">
                    <nav className="home-shortcuts" aria-label="바로가기">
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
                    {editButton('shortcuts')}
                </div>
                {editor('shortcuts')}
                {user && (
                    <MemberLists
                        canManage={user.canManage}
                        sections={sections}
                        editButton={editButton}
                        editor={editor}
                    />
                )}
            </div>
            <Page
                title="MathSite"
                slug="home"
                className="home-intro"
                editDisabled={Boolean(draft)}
                onEditingChange={setEditingBody}
                fallback={<p>관리자가 허용한 수학 강의를 온라인으로 학습할 수 있습니다.</p>}
            />
        </>
    );
}

// 로그인한 계정에 허용된 결과만 기존 목록 API에서 받는다.
function MemberLists({ canManage, sections, editButton, editor }) {
    const courses = useResource('/courses?limit=' + sections.courses.limit);
    const boards = useResource('/boards?limit=' + sections.boards.limit);
    return (
        <div className="home-lists">
            <section>
                <ListHeading
                    title={
                        canManage && sections.courses.title === defaultSections.courses.title
                            ? '강좌 목록'
                            : sections.courses.title
                    }
                    to="/courses"
                    edit={editButton('courses')}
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
            </section>
            <section>
                <ListHeading
                    title={sections.boards.title}
                    to="/boards"
                    edit={editButton('boards')}
                />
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
            </section>
        </div>
    );
}

function ListHeading({ title, to, edit }) {
    return (
        <div className="home-list-heading">
            <h2>{title}</h2>
            {edit}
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
