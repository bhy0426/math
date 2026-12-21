import { Link } from 'react-router-dom';
import { defaultSections } from '../../../../shared/home-sections.mjs';
import { useResource } from '../../shared/hooks';

// 비회원에게는 메인 응답에 포함된 공개 소개만 표시한다. 강좌 API 권한은 그대로 유지한다.
export function CourseList({ canManage, sections, guest, preview }) {
    const { limit, title } = sections.courses;
    const courses = useResource(guest ? null : '/courses?limit=' + limit);
    const items = guest ? (preview ?? []).slice(0, limit) : courses.data?.courses;
    return (
        <>
            {' '}
            <ListHeading
                title={
                    (guest || canManage) && title === defaultSections.courses.title
                        ? guest
                            ? '강좌 소개'
                            : '강좌 목록'
                        : title
                }
                to={guest ? '/login' : '/courses'}
                guest={guest}
            />
            <div className="home-courses">
                {items?.map((course, index) => (
                    <Link
                        key={course.id ?? index}
                        to={guest ? '/login' : `/courses/${course.id}`}
                        aria-label={guest ? course.title + ' · 로그인 후 수강' : undefined}
                    >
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
                    items={items}
                    empty="볼 수 있는 강좌가 없습니다."
                />
            </div>
        </>
    );
}

export function BoardList({ sections, guest }) {
    const boards = useResource(guest ? null : '/boards?limit=' + sections.boards.limit);
    if (guest)
        return (
            <>
                <ListHeading title={sections.boards.title} to="/login" guest />
                <p className="home-login-note">공지사항은 로그인 후 확인할 수 있습니다.</p>
            </>
        );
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

function ListHeading({ title, to, guest }) {
    const label = guest ? '로그인' : '전체보기';
    return (
        <div className="home-list-heading">
            <h2>{title}</h2>
            <Link to={to} aria-label={title + ' ' + label}>
                {label}
                <span aria-hidden="true">{guest ? '→' : '+'}</span>
            </Link>
        </div>
    );
}

function ListMessage({ error, items, empty }) {
    if (items?.length) return null;
    return <p role="status">{error || (items ? empty : '불러오는 중…')}</p>;
}
