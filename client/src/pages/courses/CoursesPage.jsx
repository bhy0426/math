import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import {
    AdminEditButton,
    EditRegion,
    Field,
    Form,
    Page,
    Pagination,
} from '../../shared/components';
import { usePagedResource, useResource } from '../../shared/hooks';
import orderNumber from '../../shared/orderNumber';
import CourseEditor from './CourseEditor';
import LectureEditor from './LectureEditor';
import LectureThumbnail from './LectureThumbnail';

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
            <Field label={label} name="q" type="search" maxLength={160} defaultValue={value} />
            <button>검색</button>
        </Form>
    );
}

function CourseList({ editing, editToggle }) {
    const [params, setParams] = useSearchParams();
    const search = params.get('q') || '';
    const courses = usePagedResource('/courses?q=' + encodeURIComponent(search));
    return (
        <Page title="강좌 목록" slug="courses" message={courses.error}>
            <div className="section-toolbar">
                <SearchForm
                    key={search}
                    label="강좌 검색"
                    value={search}
                    onSearch={(q) => setParams(q ? { q } : {})}
                />
                {editToggle}
            </div>
            {editing && (
                <EditRegion label="새 강좌 정보">
                    <CourseEditor />
                </EditRegion>
            )}
            {!courses.data && !courses.error && <p>불러오는 중…</p>}
            <div className="table-scroll">
                <table className="data-table">
                    <caption className="sr-only">강좌 목록</caption>
                    <thead>
                        <tr>
                            <th scope="col" className="table-number">
                                번호
                            </th>
                            <th scope="col" className="table-title">
                                강좌명
                            </th>
                            <th scope="col" className="table-description">
                                강좌 소개
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {courses.data?.courses.map((course, index) => (
                            <tr key={course.id}>
                                <td className="table-number">
                                    {orderNumber(courses.data.pagination, index)}
                                </td>
                                <td className="table-title">
                                    <Link className="table-link" to={`/courses/${course.id}`}>
                                        {course.title}
                                        {editing && !course.is_published && (
                                            <small> · 비공개</small>
                                        )}
                                    </Link>
                                </td>
                                <td className="table-description">{course.description || '—'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Pagination list={courses} />
            {courses.data?.courses.length === 0 && (
                <p>{search ? '검색 결과가 없습니다.' : '볼 수 있는 강좌가 없습니다.'}</p>
            )}
        </Page>
    );
}

function CourseDetail({ courseId, editing, editToggle }) {
    const [search, setSearch] = useState('');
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
        <Page
            title={course.data?.course.title || '강좌 상세'}
            message={course.error || lectures.error}
        >
            <div className="section-toolbar">
                <Link to="/courses">강좌 목록</Link>
                {course.data && editToggle}
            </div>
            {course.data && (
                <div className="course-detail-layout">
                    <EditRegion
                        as="aside"
                        className="course-summary"
                        label={editing && '강좌 정보'}
                    >
                        <p className="content">{course.data.course.description}</p>
                        {editing && (
                            <CourseEditor course={course.data.course} onChange={course.reload} />
                        )}
                    </EditRegion>
                    <EditRegion
                        as="section"
                        className="lecture-section"
                        label={editing && '강의 영상 · 순서 · 공개 설정'}
                    >
                        <SearchForm label="강의 영상 검색" onSearch={setSearch} />
                        <ul className="lecture-list">
                            {lectures.data?.lectures.map((lecture) => (
                                <li key={lecture.id}>
                                    <Link to={`${base}/lectures/${lecture.id}`}>
                                        <LectureThumbnail youtubeId={lecture.youtubeId} />
                                        {lecture.title}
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
                </div>
            )}
        </Page>
    );
}
