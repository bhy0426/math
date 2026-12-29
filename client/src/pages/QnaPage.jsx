import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { useAction, usePagedResource, useResource } from '../shared/hooks';
import { DeleteButton, Field, Form, ListState, PageIntro, Pagination } from '../shared/components';
import { pageActions } from '../../../shared/page-actions.mjs';
import ActionPage, {
    ActionBody,
    ActionSlot,
    focusActionField,
} from '../shared/layout-editor/ActionPage';
import orderNumber from '../shared/orderNumber';

// Q&A 화면: 질문 목록, 질문 작성·수정, 답변. 주소의 questionId로 연 질문을 기억한다.
export default function QnaPage() {
    const { user } = useAuth();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const id = Number(params.get('questionId'));
    const selectedId = Number.isSafeInteger(id) && id > 0 ? id : null;
    const [draftKey, setDraftKey] = useState(0);
    // 본인 질문에서 '질문 수정'을 눌렀을 때만 true. 다른 질문을 고르면 다시 읽기 화면이 된다.
    const [editing, setEditing] = useState(false);
    const questionPath = selectedId ? '/info/qna/' + selectedId : '/info/qna';
    const list = usePagedResource(user ? '/info/qna' : null, user?.id);
    const detail = useResource(user && selectedId ? questionPath : null, user?.id);
    const selected = detail.data?.question;
    const isOwner = selected?.user_id === user?.id;
    const action = useAction();
    const desk = useRef(null);
    const answerField = useRef(null);
    const [choosing, setChoosing] = useState(false);

    // 질문을 자동으로 고르지 않는다. 실제로 연 질문의 답변 폼만 사용한다.
    function answerQuestion() {
        if (selected) {
            focusActionField(answerField.current);
            return;
        }
        setChoosing(true);
        const first = desk.current.querySelector('.table-link');
        focusActionField(first ?? desk.current.querySelector('[role="status"]'));
    }
    useEffect(() => {
        if (!choosing || !selected) return;
        focusActionField(answerField.current);
        setChoosing(false);
    }, [choosing, selected]);

    function select(id) {
        navigate({ search: id ? '?questionId=' + id : '' }, { replace: true });
        setEditing(false);
    }
    function reset() {
        setChoosing(false);
        select(null);
        setDraftKey((value) => value + 1);
        list.reload();
    }
    function readForm(form) {
        return {
            title: form.get('title'),
            content: form.get('content'),
            isPrivate: form.has('isPrivate'),
        };
    }
    function createQuestion(form) {
        setChoosing(false);
        return action.run(() => api('POST', questionPath, readForm(form)), reset);
    }
    // 수정한 뒤에는 같은 질문의 읽기 화면으로 돌아간다.
    function editQuestion(form) {
        return action.run(
            () => api('PATCH', questionPath, readForm(form)),
            () => {
                setEditing(false);
                detail.reload();
                list.reload();
            },
        );
    }
    function deleteQuestion() {
        return action.run(() => api('DELETE', questionPath), reset);
    }
    function saveAnswer(form) {
        const method = selected.answer === null ? 'POST' : 'PATCH';
        const body = { answer: form.get('answer') };
        return action.run(() => api(method, questionPath + '/answer', body), detail.reload);
    }
    function deleteAnswer() {
        return action.run(() => api('DELETE', questionPath + '/answer'), detail.reload);
    }
    const selectionHint =
        list.data?.questions.length === 0
            ? '현재 답변할 질문이 없습니다.'
            : '목록에서 답변할 질문을 선택하세요.';
    const questions = user && (
        <ActionBody as="section" className="question-desk" ref={desk}>
            <p role="status" tabIndex={-1}>
                {list.error || detail.error || (choosing ? selectionHint : action.message)}
            </p>
            <div className="table-scroll">
                <table className="data-table">
                    <caption className="sr-only">질문 목록</caption>
                    <thead>
                        <tr>
                            <th scope="col" className="table-number">
                                번호
                            </th>
                            <th scope="col" className="table-title">
                                질문 제목
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {list.data?.questions.map((question, index) => (
                            <tr
                                key={question.id}
                                aria-current={question.id === selectedId ? 'true' : undefined}
                            >
                                <td className="table-number">
                                    {orderNumber(list.data.pagination, index)}
                                </td>
                                <td className="table-title">
                                    <button
                                        type="button"
                                        className="table-link"
                                        onClick={() => select(question.id)}
                                    >
                                        {question.title}
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!list.data && !list.error && (
                <ListState loading>질문 목록을 불러오는 중입니다.</ListState>
            )}
            {list.data?.questions.length === 0 && <ListState>등록된 질문이 없습니다.</ListState>}
            <Pagination list={list} />
        </ActionBody>
    );
    const answer = user && (
        <section className="question-desk">
            {selectedId && (
                <button className="btn" type="button" onClick={reset}>
                    새 질문 쓰기
                </button>
            )}

            {/* 질문을 고르지 않았으면 작성 폼, 골랐으면 읽기 화면(본인은 수정 가능) */}
            {!selectedId && (
                <QuestionForm
                    key={`new-${draftKey}`}
                    heading="질문 작성"
                    busy={action.busy}
                    onSubmit={createQuestion}
                />
            )}
            {selectedId && !selected && !detail.error && (
                <ListState loading>질문을 불러오는 중입니다.</ListState>
            )}
            {selected &&
                (editing ? (
                    <QuestionForm
                        key={`edit-${selected.id}`}
                        heading="질문 수정"
                        question={selected}
                        busy={action.busy}
                        onSubmit={editQuestion}
                        onCancel={() => setEditing(false)}
                    />
                ) : (
                    <QuestionView
                        question={selected}
                        canEdit={isOwner}
                        canDelete={isOwner || user.canManage}
                        busy={action.busy}
                        onEdit={() => setEditing(true)}
                        onDelete={deleteQuestion}
                    />
                ))}

            {selected && (
                <section className="qna-answer">
                    <h3 data-piece="answer-label">답변</h3>
                    {selected.answer ? (
                        <p className="content">{selected.answer}</p>
                    ) : (
                        <p className="qna-waiting">답변 대기 중</p>
                    )}
                </section>
            )}
            {selected && user.canManage && (
                <section className="edit-region edit-form">
                    <h3 data-piece="answer-title">답변 작성·수정</h3>
                    <Form
                        key={`${selected.id}:${selected.answer}`}
                        busy={action.busy}
                        onSubmit={saveAnswer}
                    >
                        <Field
                            ref={answerField}
                            label="답변"
                            as="textarea"
                            piece="field-answer"
                            name="answer"
                            placeholder="풀이에서 막힌 부분과 다음 단계를 설명해 주세요."
                            defaultValue={selected.answer || ''}
                            required
                        />
                        <button data-piece="save-answer" className="btn btn-primary">
                            답변 저장
                        </button>
                        {selected.answer !== null && (
                            <DeleteButton onDelete={deleteAnswer}>답변 삭제</DeleteButton>
                        )}
                    </Form>
                </section>
            )}
        </section>
    );
    return (
        <ActionPage
            title="Q&A"
            slug="qna"
            action={pageActions.qna}
            actionLabel={selected?.answer != null ? '답변 수정' : undefined}
            onActivate={answerQuestion}
            disabledReason={action.busy ? '질문·답변 저장을 마친 뒤 편집해 주세요.' : ''}
            regions={{
                qna: ({ active, onClose, replace }) => (
                    <div className="academy-qna">
                        <PageIntro
                            title="질문과 답변"
                            slug="qna"
                            homeEditor={{ open: active, replace, close: () => onClose() }}
                        />
                        <ActionSlot name="toolbar" />
                        {!user && <Link to="/login">로그인하고 질문하기</Link>}
                    </div>
                ),
                questions,
                answer,
            }}
        />
    );
}

// 질문 읽기 화면: 제목, 비공개 꼬리표, 작성일, 본문. 수정·삭제 버튼은 권한이 있을 때만 보인다.
function QuestionView({ question, canEdit, canDelete, busy, onEdit, onDelete }) {
    return (
        <article className="qna-question">
            <h3>{question.title}</h3>
            <p className="qna-meta">
                {question.is_private && <span className="badge">비공개</span>}
                {question.created_at &&
                    new Date(question.created_at).toLocaleDateString('ko-KR') + ' 작성'}
            </p>
            <p className="content">{question.content}</p>
            {(canEdit || canDelete) && (
                <div className="qna-actions">
                    {canEdit && (
                        <button
                            className="btn"
                            type="button"
                            data-piece="question-edit-button"
                            disabled={busy}
                            onClick={onEdit}
                        >
                            질문 수정
                        </button>
                    )}
                    {canDelete && (
                        <DeleteButton key={question.id} disabled={busy} onDelete={onDelete} />
                    )}
                </div>
            )}
        </article>
    );
}

// 질문 작성·수정 폼. question을 넘기면 그 내용으로 채운 수정 폼이 된다.
function QuestionForm({ heading, question, busy, onSubmit, onCancel }) {
    return (
        <section className="qna-form">
            <h3 data-piece={question ? 'question-edit' : 'question-write'}>{heading}</h3>
            <Form busy={busy} onSubmit={onSubmit}>
                <Field
                    label="제목"
                    piece="field-title"
                    name="title"
                    defaultValue={question?.title || ''}
                    maxLength={160}
                    required
                />
                <Field
                    label="내용"
                    as="textarea"
                    piece="field-content"
                    name="content"
                    defaultValue={question?.content || ''}
                    required
                />
                <Field
                    label="비공개 질문 (작성자와 학원 관리자만 볼 수 있음)"
                    piece="field-isprivate"
                    name="isPrivate"
                    type="checkbox"
                    defaultChecked={question ? Boolean(question.is_private) : true}
                />
                <button
                    data-piece={question ? 'save-question' : 'post-question'}
                    className="btn btn-primary"
                >
                    {question ? '수정 저장' : '질문 등록'}
                </button>
                {onCancel && (
                    <button className="btn" type="button" onClick={onCancel}>
                        취소
                    </button>
                )}
            </Form>
        </section>
    );
}
