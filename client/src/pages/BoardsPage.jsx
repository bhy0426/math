import { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { useAction, useResource } from '../shared/hooks';
import { pageActions } from '../../../shared/page-actions.mjs';
import ActionPage, {
    ActionBody,
    ActionSlot,
    focusActionField,
} from '../shared/layout-editor/ActionPage';
import useBoardList from './boards/useBoardList';
import { DeleteButton, Field, Form, ListState, Pagination } from '../shared/components';

export default function BoardsPage() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const boardId = params.get('boardId');
    const selectedId = /^[1-9]\d*$/.test(boardId) ? boardId : null;
    const [draftKey, setDraftKey] = useState(0);
    const boardPath = selectedId ? '/boards/' + selectedId : '/boards';
    const list = useBoardList();
    const detail = useResource(selectedId ? boardPath : null);
    const selected = detail.data?.board;
    const action = useAction();
    const draftSubmission = useRef(null);
    const detailView = useRef(null);
    const location = useLocation();

    // 쪽지에서 열었을 때는 긴 공지 목록 다음에 있는 본문까지 이동한다.
    const ready = Boolean((list.data || list.error) && (selected || detail.error));
    useEffect(() => {
        if (!location.state?.fromNotification || !ready) return;
        const frame = requestAnimationFrame(() => {
            if (!detailView.current) return;
            detailView.current.focus({ preventScroll: true });
            detailView.current.scrollIntoView({ block: 'start' });
        });
        return () => cancelAnimationFrame(frame);
    }, [location, ready]);

    // 새 공지를 작성 중이면 입력값과 중복 등록 방지 키를 유지한다.
    const draftTitle = useRef(null);
    const [startDraft, setStartDraft] = useState(false);
    useEffect(() => {
        if (!startDraft || selectedId) return;
        focusActionField(draftTitle.current);
        setStartDraft(false);
    }, [startDraft, selectedId]);

    function writeBoard() {
        if (selectedId) reset();
        setStartDraft(true);
    }

    function reset() {
        draftSubmission.current = null;
        setParams({}, { replace: true });
        setDraftKey((value) => value + 1);
        list.reload();
    }
    function saveBoard(form) {
        const method = selected ? 'PATCH' : 'POST';
        const body = {
            title: form.get('title'),
            content: form.get('content'),
            popupEnabled: form.has('popupEnabled'),
            isPinned: form.has('isPinned'),
        };
        if (method === 'PATCH') return action.run(() => api(method, boardPath, body), reset);
        const draft = JSON.stringify(body);
        if (draftSubmission.current?.draft !== draft)
            draftSubmission.current = { draft, key: crypto.randomUUID() };
        const idempotencyKey = draftSubmission.current.key;
        return action.run(() => api('POST', boardPath, body, { idempotencyKey }), reset);
    }
    function deleteBoard() {
        return action.run(() => api('DELETE', boardPath), reset);
    }
    return (
        <ActionPage
            title="공지사항"
            slug="boards"
            message={action.message || list.error || detail.error}
            action={pageActions.boards}
            headingAction={<ActionSlot name="toolbar" />}
            onActivate={writeBoard}
            disabledReason={action.busy ? '공지 저장을 마친 뒤 편집해 주세요.' : ''}
            regions={{
                list: (
                    <ActionBody className="board-layout">
                        <div className="table-scroll">
                            <table className="data-table">
                                <caption className="sr-only">공지 목록</caption>
                                <thead>
                                    <tr>
                                        <th scope="col" className="table-number">
                                            번호
                                        </th>
                                        <th scope="col" className="table-title">
                                            공지 제목
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {list.data?.boards.map((board, index) => (
                                        // 고정 공지 줄과 지금 열어 본 공지 줄은 배경색으로 구분한다.
                                        <tr
                                            key={board.id}
                                            className={board.is_pinned ? 'is-pinned' : undefined}
                                            aria-current={
                                                String(board.id) === selectedId ? 'true' : undefined
                                            }
                                        >
                                            <td className="table-number">
                                                {list.data.pagination.startNumber - index}
                                            </td>
                                            <td className="table-title">
                                                <button
                                                    type="button"
                                                    className="table-link"
                                                    onClick={() => setParams({ boardId: board.id })}
                                                >
                                                    {board.is_pinned && (
                                                        <span className="badge">고정</span>
                                                    )}
                                                    {board.title}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            {!list.data && !list.error && (
                                <ListState loading>공지 목록을 불러오는 중입니다.</ListState>
                            )}
                            {list.data?.boards.length === 0 && (
                                <ListState>아직 등록된 공지가 없습니다.</ListState>
                            )}
                            <Pagination list={list} />
                        </div>
                    </ActionBody>
                ),
                detail: (
                    <div className="board-layout">
                        {' '}
                        <div className="board-detail" ref={detailView} tabIndex={-1}>
                            {detail.error && (
                                <button className="btn" onClick={() => setParams({})}>
                                    목록으로
                                </button>
                            )}
                            {selected && (
                                <section className="board-reading">
                                    <button type="button" className="btn" onClick={reset}>
                                        목록으로
                                    </button>
                                    <h3>{selected.title}</h3>
                                    <p className="content">{selected.content}</p>
                                    {user.canManage && (
                                        <SendNotification key={selected.id} board={selected} />
                                    )}
                                </section>
                            )}
                            {user.canManage && (!selectedId || selected) && (
                                <section className="edit-region edit-form">
                                    <h3 data-piece="board-form-title">공지 작성·수정</h3>
                                    <Form
                                        key={selectedId || `new-${draftKey}`}
                                        busy={action.busy}
                                        onSubmit={saveBoard}
                                    >
                                        <Field
                                            ref={draftTitle}
                                            label="제목"
                                            piece="field-title"
                                            name="title"
                                            placeholder="예시) 겨울방학 특강 일정 안내"
                                            defaultValue={selected?.title || ''}
                                            maxLength={160}
                                            required
                                        />
                                        <Field
                                            label="내용"
                                            as="textarea"
                                            piece="field-content"
                                            name="content"
                                            placeholder="대상 학년, 수업 날짜와 시간, 준비물을 적어 주세요."
                                            defaultValue={selected?.content || ''}
                                            required
                                        />
                                        <Field
                                            label="공지 상단 고정"
                                            piece="field-ispinned"
                                            name="isPinned"
                                            type="checkbox"
                                            defaultChecked={Boolean(selected?.is_pinned)}
                                        />
                                        <Field
                                            label="로그인 시 팝업 표시 (최신 설정 공지 1개)"
                                            piece="field-popupenabled"
                                            name="popupEnabled"
                                            type="checkbox"
                                            defaultChecked={Boolean(selected?.popup_enabled)}
                                        />
                                        <button data-piece="save-board" className="btn btn-primary">
                                            저장
                                        </button>
                                        <button
                                            data-piece="new-board"
                                            className="btn"
                                            type="button"
                                            onClick={reset}
                                        >
                                            새 공지
                                        </button>
                                        {selected && (
                                            <DeleteButton
                                                key={selected.id}
                                                onDelete={deleteBoard}
                                            />
                                        )}
                                    </Form>
                                </section>
                            )}
                        </div>
                    </div>
                ),
            }}
        />
    );
}

function SendNotification({ board }) {
    const action = useAction();
    function send(remind) {
        const question = `저장된 ‘${board.title}’ 공지를 ${remind ? '다시 알릴까요?' : '쪽지로 발송할까요?'}\n저장 전 수정 내용은 포함되지 않습니다.`;
        const audience = remind
            ? '본인을 제외한 활성 회원에게 보냅니다. 읽거나 지운 공지 알림도 다시 표시됩니다.'
            : '본인과 이미 받은 회원을 제외한 모든 활성 회원에게 보냅니다.';
        if (window.confirm(question + '\n' + audience)) {
            action.run(() => api('POST', '/notifications', { boardId: board.id, remind }));
        }
    }

    return (
        <div className="notification-send">
            <button
                className="btn"
                type="button"
                disabled={action.busy}
                onClick={() => send(false)}
            >
                쪽지 발송
            </button>
            <button className="btn" type="button" disabled={action.busy} onClick={() => send(true)}>
                공지 재알림
            </button>
            <span role="status">{action.busy ? '보내는 중…' : action.message}</span>
        </div>
    );
}
