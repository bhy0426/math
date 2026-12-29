import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { DeleteButton, Page, Pagination } from '../shared/components';
import DropdownMenu from '../shared/DropdownMenu';
import { useAction, usePagedResource, useResource } from '../shared/hooks';
import { managerTabPath, messageTab } from './manager/navigation';
import './notifications.css';

// 헤더와 열려 있는 목록만 다시 읽는다. 회원 데이터는 각 화면에서 관리한다.
const inbox = new EventTarget();
function refreshInbox() {
    inbox.dispatchEvent(new Event('refresh'));
}

function useInboxRefresh(reload) {
    useEffect(() => {
        inbox.addEventListener('refresh', reload);
        return () => inbox.removeEventListener('refresh', reload);
    }, [reload]);
}

export function NotificationMenu() {
    const count = useResource('/notifications/unread-count');
    useInboxRefresh(count.reload);
    useEffect(() => {
        function refreshVisible() {
            if (!document.hidden) refreshInbox();
        }
        const timer = setInterval(refreshVisible, 60_000);
        document.addEventListener('visibilitychange', refreshVisible);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', refreshVisible);
        };
    }, []);

    const unread = count.data?.unreadCount;
    const label = (
        <>
            <svg
                width="17"
                height="17"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
            >
                <rect x="2" y="4" width="16" height="12" rx="1" />
                <path d="m2 5 8 6 8-6" />
            </svg>
            <span className="sr-only" aria-live="polite">
                {unread == null ? '쪽지' : `쪽지, 읽지 않은 쪽지 ${unread}개`}
            </span>
            <span className="notification-label" aria-hidden="true">
                쪽지
            </span>
            {unread != null && (
                <strong className={unread ? 'has-unread' : ''} aria-hidden="true">
                    {unread > 99 ? '99+' : unread}
                </strong>
            )}
        </>
    );
    return (
        <DropdownMenu label={label} className="notification-menu">
            <div className="notification-panel">
                <strong>최근 쪽지</strong>
                <NotificationList compact onOpen={count.reload} />
            </div>
        </DropdownMenu>
    );
}

export default function NotificationsPage() {
    const { user } = useAuth();
    return (
        <Page
            title="쪽지함"
            slug="inbox"
            className="page--inbox"
            regions={{
                compose: user.canManage && (
                    <Link
                        data-piece="compose"
                        className="compose-link"
                        to={managerTabPath(messageTab)}
                    >
                        {messageTab.label}
                    </Link>
                ),
            }}
        >
            <NotificationList />
        </Page>
    );
}

const receivedAt = new Intl.DateTimeFormat('ko-KR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Seoul',
});

function NotificationList({ compact = false, onOpen }) {
    const list = usePagedResource(compact ? '/notifications?limit=5' : '/notifications');
    const rows = list.data?.notifications;
    const action = useAction();
    const navigate = useNavigate();
    const pending = useRef(null);
    const [opened, setOpened] = useState(null);
    useInboxRefresh(list.reload);
    useEffect(() => {
        onOpen?.();
    }, [onOpen]);
    useEffect(() => () => pending.current?.abort(), []);

    function update(path, method = 'PATCH') {
        return action.run(async () => {
            const controller = new AbortController();
            pending.current = controller;
            const result = await api(method, '/notifications/' + path, undefined, {
                signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            if (method === 'DELETE') list.changePage(1);
            refreshInbox();
            if (result.note) setOpened(result.note);
            if (result.boardId) {
                navigate('/boards?boardId=' + result.boardId, {
                    state: { fromNotification: true },
                });
            }
            return result;
        });
    }

    return (
        <>
            <p role="status">{list.error || action.message || (!rows && '쪽지를 불러오는 중…')}</p>
            {rows?.length === 0 && <p className="notification-empty">받은 쪽지가 없습니다.</p>}
            {opened && <MessageReader note={opened} close={() => setOpened(null)} />}
            <ul className="notification-list" aria-label="받은 쪽지">
                {rows?.map(({ id, board, note, created_at, read_at }) => (
                    <li key={id}>
                        <button
                            type="button"
                            className={read_at ? '' : 'is-unread'}
                            disabled={action.busy}
                            onClick={() => update(id + '/read')}
                        >
                            <span className="notification-state">
                                {read_at ? '읽음' : '안 읽음'}
                            </span>
                            <span className="notification-title">
                                {board ? '[공지] ' + board.title : note.title}
                            </span>
                            <time dateTime={created_at}>
                                {receivedAt.format(new Date(created_at))}
                            </time>
                        </button>
                    </li>
                ))}
            </ul>
            <div className="notification-actions">
                <button
                    type="button"
                    disabled={action.busy || !rows?.length}
                    data-piece="read-all"
                    onClick={() => update('read-all')}
                >
                    전체 읽기
                </button>
                <DeleteButton
                    disabled={action.busy || !rows?.length}
                    piece="remove-read"
                    confirmLabel="삭제 확인"
                    onDelete={() => update('read', 'DELETE')}
                >
                    읽은 쪽지 삭제
                </DeleteButton>
                {compact && <Link to="/notifications">쪽지함 바로가기</Link>}
            </div>
            {!compact && <Pagination label="쪽지 목록 페이지" list={list} disabled={action.busy} />}
        </>
    );
}

function MessageReader({ note, close }) {
    const dialog = useRef(null);
    useEffect(() => {
        dialog.current.showModal();
    }, []);
    return (
        <dialog
            className="message-reader"
            ref={dialog}
            aria-label="받은 쪽지"
            onClose={close}
            onKeyDown={(event) => {
                if (event.key === 'Escape') event.stopPropagation();
            }}
        >
            <h2>{note.title}</h2>
            <time dateTime={note.created_at}>{receivedAt.format(new Date(note.created_at))}</time>
            <p>{note.content}</p>
            <button className="btn" type="button" onClick={() => dialog.current.close()}>
                닫기
            </button>
        </dialog>
    );
}
