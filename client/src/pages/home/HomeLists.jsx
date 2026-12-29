import { Link } from 'react-router-dom';
import { defaultSections } from '../../../../shared/home-sections.mjs';
import { useResource } from '../../shared/hooks';
import BookCover from '../../shared/BookCover';

// 비회원에게는 메인 응답에 포함된 공개 소개만 표시한다. 강좌 API 권한은 그대로 유지한다.
export function CourseList({ canManage, sections, guest, preview, hideTitle }) {
    const { limit, title } = sections.courses;
    const courses = useResource(guest ? null : '/courses?limit=' + limit);
    const items = guest ? (preview ?? []).slice(0, limit) : courses.data?.courses;
    return (
        <>
            <ListHeading
                hideTitle={hideTitle}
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
                        <BookCover title={course.title} index={index} />
                        <span className="course-caption">
                            <small data-private={(canManage && !course.is_published) || undefined}>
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

export function BoardList({ sections, guest, hideTitle }) {
    const boards = useResource(guest ? null : '/boards?limit=' + sections.boards.limit);
    if (guest)
        return (
            <>
                <ListHeading hideTitle={hideTitle} title={sections.boards.title} />
                <Link className="notice-invite" to="/login">
                    <strong data-piece="notice-title">수업 소식과 일정</strong>
                    <span data-piece="notice-link">로그인하고 공지 보기</span>
                </Link>
            </>
        );
    return (
        <>
            <ListHeading hideTitle={hideTitle} title={sections.boards.title} to="/boards" />
            <div className="home-notices">
                {boards.data?.boards.map((board) => (
                    <Link key={board.id} to={`/boards?boardId=${board.id}`}>
                        <span>{board.title}</span>
                        {board.is_pinned && <strong>고정</strong>}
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

function ListHeading({ title, to, guest, hideTitle }) {
    const label = guest ? '로그인' : '전체보기';
    return (
        <div className="home-list-heading">
            <h2
                data-piece="heading"
                className={hideTitle ? 'region-heading-accessible' : undefined}
            >
                {title}
            </h2>
            {to && (
                <Link data-piece="list-link" to={to} aria-label={title + ' ' + label}>
                    {label}
                    {!guest && <span aria-hidden="true">+</span>}
                </Link>
            )}
        </div>
    );
}

function ListMessage({ error, items, empty }) {
    if (items?.length) return null;
    return <p role="status">{error || (items ? empty : '불러오는 중…')}</p>;
}
