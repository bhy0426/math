import { Link } from 'react-router-dom';
import { defaultSections } from '../../../../shared/home-sections.mjs';
import { useResource } from '../../shared/hooks';

// 로그인한 계정에 허용된 결과만 기존 목록 API에서 받는다.
export function CourseList({ canManage, sections }) {
    const courses = useResource('/courses?limit=' + sections.courses.limit);
    return (
        <>
            {' '}
            <ListHeading
                title={
                    canManage && sections.courses.title === defaultSections.courses.title
                        ? '강좌 목록'
                        : sections.courses.title
                }
                to="/courses"
            />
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
        </>
    );
}

export function BoardList({ sections }) {
    const boards = useResource('/boards?limit=' + sections.boards.limit);
    return (
        <>
            {' '}
            <ListHeading title={sections.boards.title} to="/boards" />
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
        </>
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
