import { useEffect, useRef, useState } from 'react';
import { api } from '../../shared/api';
import { DeleteButton, Field, Form, Pagination } from '../../shared/components';
import { useAction, usePagedResource } from '../../shared/hooks';
import StudentChecklist from './StudentChecklist';
import PagedAccessSelect, { useAccessOptions } from './PagedAccessSelect';

export default function GroupAccess({ group, students, busy }) {
    const courses = useAccessOptions('/courses', 'courses');
    const courseId = courses.selected?.id;
    const activeStudents = students.filter((student) => student.status === 'active');
    const [includeSuspended, setIncludeSuspended] = useState(false);
    const [userIds, setUserIds] = useState(() => activeStudents.map((student) => student.id));
    const visibleStudents = includeSuspended ? students : activeStudents;
    const selectedStudents = visibleStudents.filter((student) => userIds.includes(student.id));
    const selectedUsers = selectedStudents.map((student) => student.id);
    const canGrant = selectedStudents.every((student) => student.status === 'active');
    const action = useAction();
    const disabled = busy || action.busy;
    return (
        <section>
            <h4>그룹 시청 권한</h4>
            <p>
                이번에 선택한 학생과 강의에 시청 권한을 적용합니다. 나중에 그룹에 추가한 학생은 따로
                선택해 주세요.
            </p>
            {students.length > activeStudents.length && (
                <Field
                    label="정지 학생 포함 (권한 회수용)"
                    type="checkbox"
                    checked={includeSuspended}
                    onChange={(event) => setIncludeSuspended(event.target.checked)}
                    disabled={disabled}
                />
            )}
            <StudentChecklist
                label="권한을 바꿀 학생"
                students={visibleStudents}
                selectedIds={selectedUsers}
                onChange={setUserIds}
                disabled={disabled}
            />
            <PagedAccessSelect
                label="강좌 선택"
                placeholder="강좌 선택"
                paginationLabel="강좌 페이지"
                options={courses}
                disabled={disabled}
            />
            <p role="status">{courses.list.error || action.message}</p>
            {courseId && (
                <LectureSelection
                    key={courseId}
                    courseId={courseId}
                    groupId={group.id}
                    userIds={selectedUsers}
                    canGrant={canGrant}
                    action={action}
                    disabled={disabled}
                />
            )}
        </section>
    );
}

async function loadLectureIds(path, signal) {
    const ids = new Set();
    let hasNext;
    let page = 1;
    do {
        const result = await api('GET', path + '?page=' + page + '&limit=100', undefined, {
            signal,
        });
        for (const lecture of result.lectures) ids.add(lecture.id);
        hasNext = result.pagination.hasNext;
        page += 1;
    } while (hasNext);
    return [...ids];
}

function LectureSelection({ courseId, groupId, userIds, canGrant, action, disabled }) {
    const path = '/courses/' + courseId + '/lectures';
    const list = usePagedResource(path);
    const lectures = list.data?.lectures ?? [];
    const [lectureIds, setLectureIds] = useState([]);
    const [allIds, setAllIds] = useState(null);
    const selected = new Set(lectureIds);
    const completePage = list.page === 1 && list.data && !list.hasNext;
    const knownIds = completePage ? lectures.map((lecture) => lecture.id) : allIds;
    const allSelected = Boolean(knownIds?.length && knownIds.every((id) => selected.has(id)));
    const canApply = userIds.length > 0 && lectureIds.length > 0;
    const selection = useAction();
    const pending = useRef(null);
    useEffect(() => () => pending.current?.abort(), []);

    function toggleAll() {
        if (allSelected) {
            setLectureIds([]);
            return;
        }
        const controller = new AbortController();
        pending.current = controller;
        return selection.run(async () => {
            const ids = completePage ? knownIds : await loadLectureIds(path, controller.signal);
            setAllIds(ids);
            setLectureIds(ids.length && ids.every((id) => selected.has(id)) ? [] : ids);
        });
    }

    if (list.data && list.page === 1 && !lectures.length)
        return <p>이 강좌에 등록된 강의가 없습니다.</p>;
    if (list.error && !list.data) return <p role="status">{list.error}</p>;

    function apply(change, expiry) {
        if (!canApply || (change === 'grant' && !canGrant)) return;
        return action.run(() =>
            api('POST', `/manager/groups/${groupId}/access`, {
                action: change,
                userIds,
                lectureIds,
                ...(expiry && { expiresAt: new Date(expiry).toISOString() }),
            }),
        );
    }
    return (
        <Form
            busy={disabled || selection.busy}
            onSubmit={(form) => apply('grant', form.get('expiresAt'))}
        >
            <fieldset className="selection-list">
                <legend>권한을 바꿀 강의</legend>
                <p role="status">{selection.message || list.error}</p>
                <button className="btn" type="button" onClick={toggleAll} disabled={!list.data}>
                    {allSelected ? '강의 전체 해제' : '강의 전체 선택'}
                </button>
                <div className="selection-grid">
                    {lectures.map((item) => (
                        <label key={item.id}>
                            <input
                                type="checkbox"
                                checked={selected.has(item.id)}
                                onChange={(event) =>
                                    setLectureIds(
                                        event.target.checked
                                            ? [...lectureIds, item.id]
                                            : lectureIds.filter((id) => id !== item.id),
                                    )
                                }
                            />{' '}
                            {item.title}
                        </label>
                    ))}
                </div>
            </fieldset>
            <Pagination list={list} label="강의 페이지" />
            <Field label="시청 만료일 (비우면 기본 기간)" name="expiresAt" type="datetime-local" />
            <p>
                선택한 학생 {userIds.length}명 · 강의 {lectureIds.length}개
            </p>
            <button className="btn btn-primary" disabled={!canApply || !canGrant}>
                시청 허용
            </button>
            <DeleteButton
                key={userIds.join(',') + ':' + lectureIds.join(',')}
                disabled={!canApply}
                confirmLabel="확인 · 선택한 권한 회수"
                onDelete={() => apply('revoke')}
            >
                시청 권한 회수
            </DeleteButton>
        </Form>
    );
}
