import { Link } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { Page } from '../shared/components';
import { useResource } from '../shared/hooks';
import textbooks from '../assets/site/textbooks.webp';
import school from '../assets/site/school.svg';
import play from '../assets/site/play.svg';
import question from '../assets/site/qna.svg';
import news from '../assets/site/news.svg';
import './home.css';

const shortcuts = [
    { to: '/info', label: '학원 소개', text: '수업 방식과 교육 방향', icon: school },
    { to: '/courses', label: '강좌 찾기', text: '수강 가능한 강좌 보기', icon: play },
    { to: '/info#qna', label: '질문과 답변', text: '궁금한 내용 질문하기', icon: question },
    { to: '/boards', label: '공지사항', text: '학원 소식과 일정 확인', icon: news },
];

export default function HomePage() {
    const { user } = useAuth();
    return (
        <>
            <div className="home">
                <section className="home-banner">
                    <img src={textbooks} alt="" fetchPriority="high" />
                    <div className="banner-copy">
                        <span>예비 고1을 위한 수학</span>
                        <h1>
                            고등 수학의 첫걸음,
                            <br />
                            <strong>공통수학 1</strong>
                        </h1>
                        <p>다항식부터 행렬까지, 핵심 개념과 대표 유형을 한 번에.</p>
                        <Link to="/courses">
                            강좌 살펴보기
                            <i aria-hidden="true" />
                        </Link>
                    </div>
                </section>
                <nav className="home-shortcuts" aria-label="바로가기">
                    {shortcuts.map(({ to, label, text, icon }) => (
                        <Link key={to} to={to}>
                            <img src={icon} alt="" />
                            <span>
                                <b>{label}</b>
                                <small>{text}</small>
                            </span>
                        </Link>
                    ))}
                </nav>
                {user && <MemberLists canManage={user.canManage} />}
            </div>
            <Page
                title="MathSite"
                slug="home"
                className="home-intro"
                fallback={<p>관리자가 허용한 수학 강의를 온라인으로 학습할 수 있습니다.</p>}
            />
        </>
    );
}

// 로그인한 계정에 허용된 결과만 기존 목록 API에서 받는다.
function MemberLists({ canManage }) {
    const courses = useResource('/courses?limit=2');
    const boards = useResource('/boards?limit=4');
    return (
        <div className="home-lists">
            <section>
                <ListHeading title={canManage ? '강좌 목록' : '수강 가능 강좌'} to="/courses" />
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
                <ListHeading title="공지사항" to="/boards" />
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
