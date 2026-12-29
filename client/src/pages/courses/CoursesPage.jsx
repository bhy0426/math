import { pageActions } from '../../../../shared/page-actions.mjs';
import ActionPage, { ActionSlot } from '../../shared/layout-editor/ActionPage';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import {
    AdminEditButton,
    EditRegion,
    Field,
    Form,
    ListState,
    Pagination,
} from '../../shared/components';
import { usePagedResource, useResource } from '../../shared/hooks';
import orderNumber from '../../shared/orderNumber';
import BookCover from '../../shared/BookCover';
import CourseEditor from './CourseEditor';
import LectureEditor from './LectureEditor';
import LectureThumbnail from './LectureThumbnail';
import './courses.css';

export default function CoursesPage() {
    const { courseId } = useParams();
    const { user } = useAuth();
    const [editMode, setEditMode] = useState(false);
    const viewer = `${user.id}:${user.canManage}`;
    const editing = user.canManage && editMode;
    const editToggle = user.canManage && (
        <AdminEditButton
            title={editing ? '강좌·영상 편집 종료' : '강좌·영상 관리'}
            aria-pressed={editing}
            onClick={() => setEditMode(!editMode)}
        >
            {editing ? '강좌 관리 종료' : '강좌 관리'}
        </AdminEditButton>
    );
    return courseId ? (
        <CourseDetail
            key={`${viewer}:${courseId}`}
            courseId={courseId}
            editing={editing}
            editToggle={editToggle}
        />
    ) : (
        <CourseList key={viewer} editing={editing} editToggle={editToggle} />
    );
}

function SearchForm({ label, onSearch, value }) {
    return (
        <Form className="search-form" onSubmit={(form) => onSearch(form.get('q').trim())}>
            <Field
                label={label}
                piece="field-q"
                name="q"
                type="search"
                maxLength={160}
                defaultValue={value}
            />
            <button data-piece="search-button" className="btn btn-primary">
                검색
            </button>
        </Form>
    );
}

function CourseList({ editing, editToggle }) {
    const [params, setParams] = useSearchParams();
    const search = params.get('q') || '';
    const courses = usePagedResource('/courses?q=' + encodeURIComponent(search));
    return (
        <ActionPage
            disabledReason={editing ? '강좌 관리를 먼저 종료해 주세요.' : ''}
            action={pageActions.courses}
            registration={(close) => <CourseEditor onClose={close} />}
            title="강좌 목록"
            className="course-library"
            slug="courses"
            message={courses.error}
            regions={{
                toolbar: (
                    <div className="section-toolbar">
                        <ResultsTitle title={search ? '검색 결과' : '전체 강좌'} list={courses} />
                        <SearchForm
                            key={search}
                            label="강좌 검색"
                            value={search}
                            onSearch={(q) => setParams(q ? { q } : {})}
                        />
                        <ActionSlot name="toolbar">{editToggle}</ActionSlot>
                    </div>
                ),
            }}
        >
            {editing && (
                <EditRegion label="새 강좌 정보">
                    <CourseEditor />
                </EditRegion>
            )}
            {!courses.data && !courses.error && (
                <ListState loading>강좌 목록을 불러오는 중입니다.</ListState>
            )}
            {/* 강좌는 카드로 보여 준다. 카드 전체가 강좌 상세로 가는 링크다. */}
            <ActionSlot name="content" />
            <ul className="course-grid" aria-label="강좌 목록">
                {courses.data?.courses.map((course, index) => (
                    <li key={course.id}>
                        <Link
                            className="course-card"
                            to={`/courses/${course.id}`}
                            state={{ coverIndex: index }}
                        >
                            <span className="course-jacket">
                                <BookCover title={course.title} index={index} />
                            </span>
                            <span className="course-blurb">
                                <span className="course-card-number">
                                    <span>No. {orderNumber(courses.data.pagination, index)}</span>
                                    {editing && !course.is_published && (
                                        <span className="badge">비공개</span>
                                    )}
                                </span>
                                <strong className="course-card-title">{course.title}</strong>
                                {course.teacher && (
                                    <span className="course-card-teacher">
                                        강사 {course.teacher}
                                    </span>
                                )}
                                <span className="course-card-description">
                                    {course.description || '강좌 소개가 아직 없습니다.'}
                                </span>
                                <span className="course-open">강좌 보기</span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
            <Pagination list={courses} />
            {courses.data?.courses.length === 0 && (
                <ListState>
                    {search
                        ? `‘${search}’에 맞는 강좌가 없습니다. 다른 검색어로 찾아 보세요.`
                        : '아직 볼 수 있는 강좌가 없습니다.'}
                </ListState>
            )}
        </ActionPage>
    );
}

function ResultsTitle({ title, list }) {
    return (
        <h3>
            <span data-piece={title === '검색 결과' ? 'search-result' : 'collection-title'}>
                {title}
            </span>{' '}
            <span>{list.data?.pagination?.total}</span>
        </h3>
    );
}

function CourseDetail({ courseId, editing, editToggle }) {
    const { state } = useLocation();
    const [search, setSearch] = useState('');
    const [registered, setRegistered] = useState('');
    const base = `/courses/${courseId}`;
    const course = useResource(base);
    const lectures = usePagedResource(
        course.data ? `${base}/lectures?q=${encodeURIComponent(search)}` : null,
    );
    const processing =
        editing &&
        !lectures.error &&
        lectures.data?.lectures.some((row) => row.videoStatus === 'PROCESSING');
    useEffect(() => {
        if (!processing) return;
        const timer = setInterval(lectures.reload, 3000);
        return () => clearInterval(timer);
    }, [processing, lectures.reload]);

    return (
        <ActionPage
            disabledReason={editing ? '강좌 관리를 먼저 종료해 주세요.' : ''}
            action={pageActions['course-detail']}
            registration={
                lectures.data
                    ? (close) => (
                          <LectureEditor
                              courseId={courseId}
                              streamingEnabled={lectures.data.streamingEnabled}
                              onClose={close}
                              onChange={(result) => {
                                  setRegistered(result.message);
                                  close();
                                  lectures.reload();
                              }}
                          />
                      )
                    : null
            }
            className="course-library"
            title={course.data?.course.title || '강좌 상세'}
            slug="course-detail"
            documentTitle={course.data?.course.title || '강좌 상세'}
            message={course.error || lectures.error || registered}
            regions={{
                toolbar: (
                    <div className="section-toolbar">
                        <Link className="course-return" to="/courses">
                            강좌 목록
                        </Link>
                        <ActionSlot name="toolbar">{course.data && editToggle}</ActionSlot>
                    </div>
                ),
                summary: course.data && (
                    <EditRegion
                        as="aside"
                        className="course-summary"
                        label={editing && '강좌 정보'}
                    >
                        <div className="course-introduction">
                            <BookCover
                                title={course.data.course.title}
                                index={state?.coverIndex ?? 0}
                            />
                            <div>
                                <h3 data-piece="course-title">강좌 소개</h3>
                                {course.data.course.teacher && (
                                    <p className="course-card-teacher">
                                        강사 {course.data.course.teacher}
                                    </p>
                                )}
                                <p className="content">{course.data.course.description}</p>
                            </div>
                        </div>
                        {editing && (
                            <CourseEditor course={course.data.course} onChange={course.reload} />
                        )}
                    </EditRegion>
                ),
            }}
        >
            {course.data && (
                <EditRegion
                    as="section"
                    className="lecture-section"
                    label={editing && '강의 영상 · 순서 · 공개 설정'}
                >
                    <div className="section-toolbar">
                        <ResultsTitle title={search ? '검색 결과' : '강의 목록'} list={lectures} />
                        <SearchForm label="강의 영상 검색" onSearch={setSearch} />
                    </div>
                    <ActionSlot name="content" />
                    <ul className="lecture-list">
                        {lectures.data?.lectures.map((lecture) => (
                            <li key={lecture.id}>
                                <Link to={`${base}/lectures/${lecture.id}`}>
                                    <LectureThumbnail youtubeId={lecture.youtubeId} />
                                    <span className="lecture-caption">
                                        {lecture.position && <small>{lecture.position}강</small>}
                                        <strong>{lecture.title}</strong>
                                        {lecture.description && <span>{lecture.description}</span>}
                                    </span>
                                    <span className="course-open" aria-hidden="true">
                                        강의 보기
                                    </span>
                                </Link>
                                {editing && (
                                    <LectureEditor
                                        courseId={courseId}
                                        lecture={lecture}
                                        streamingEnabled={lectures.data.streamingEnabled}
                                        onChange={lectures.reload}
                                    />
                                )}
                            </li>
                        ))}
                    </ul>
                    <Pagination list={lectures} />
                    {lectures.data?.lectures.length === 0 && (
                        <p>{search ? '검색 결과가 없습니다.' : '표시할 강의가 없습니다.'}</p>
                    )}
                    {editing && lectures.data && (
                        <LectureEditor
                            courseId={courseId}
                            streamingEnabled={lectures.data.streamingEnabled}
                            onChange={lectures.reload}
                        />
                    )}
                </EditRegion>
            )}
        </ActionPage>
    );
}
