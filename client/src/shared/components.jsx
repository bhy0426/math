import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { usePageContent, PageContent } from './page-content';
const PageEditor = lazy(() => import('./page-editor/PageEditor'));

export function canEditPage(user) {
    return Boolean(user?.canManage && user.role === 'admin');
}

// 편집 진입 버튼은 각 화면에서 권한을 확인한 뒤에만 표시한다.
export function AdminEditButton({ children, className = '', ...props }) {
    return (
        <button type="button" className={`admin-edit ${className}`} {...props}>
            <span aria-hidden="true">
                <svg
                    width="15"
                    height="15"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                >
                    <path d="m3 13 10-10a2.8 2.8 0 0 1 4 4L7 17l-5 1zM11 5l4 4" />
                </svg>
                관리자
            </span>
            {children}
        </button>
    );
}

// 편집 권한이 있는 화면만 label을 넘긴다. 조회와 미리보기에서는 원래 요소만 남긴다.
export function EditRegion({ as: Tag = 'div', className = '', label, action, children, ...props }) {
    return (
        <Tag className={label ? `edit-region ${className}` : className || undefined} {...props}>
            {label && (
                <div className="edit-region-bar">
                    <strong>{label}</strong>
                    {action}
                </div>
            )}
            {children}
        </Tag>
    );
}

// slug가 있는 화면은 공통 안내 콘텐츠를 사용한다. 학원 업무 화면은 children으로 받는다.
export function Page({
    title,
    slug,
    fallback,
    message,
    children,
    className = '',
    editDisabled = false,
    onEditingChange,
}) {
    const { user } = useAuth();
    const [editing, setEditing] = useState(false);
    const [version, setVersion] = useState(0);
    const [notice, setNotice] = useState('');
    const { page, status } = usePageContent(slug, version);
    const { hash, key } = useLocation();
    // 소개 본문과 사진이 늦게 도착해도 #qna 등 연결된 위치를 유지한다.
    useEffect(() => {
        if (!hash || status === 'loading') return;
        const target = document.getElementById(hash.slice(1));
        if (!target) return;
        const scroll = () => target.scrollIntoView();
        scroll();
        const pending = new AbortController();
        for (const image of document.querySelectorAll('.page-intro img')) {
            if (!image.complete)
                image.addEventListener('load', scroll, { once: true, signal: pending.signal });
        }
        return () => pending.abort();
    }, [hash, key, status]);
    const heading = page?.title || title;
    const canEdit = Boolean(slug && !editDisabled && canEditPage(user));
    useEffect(() => {
        onEditingChange?.(editing);
    }, [editing, onEditingChange]);
    useEffect(() => {
        document.title = heading + ' | MathSite';
    }, [heading]);
    useEffect(() => {
        setEditing(false);
        setNotice('');
    }, [slug, canEdit]);
    const content = page ? (
        <PageContent html={page.html} />
    ) : (
        ['missing', 'error'].includes(status) && fallback
    );
    return (
        <article className={`page-layout ${className}`} data-page={slug}>
            <EditRegion
                className="page-intro"
                label={canEdit && !editing && '페이지 제목 · 안내 본문'}
                action={
                    <AdminEditButton
                        title="페이지 제목과 글·사진·자유 배치 편집"
                        onClick={() => {
                            setNotice('');
                            setEditing(true);
                        }}
                    >
                        페이지 편집
                    </AdminEditButton>
                }
            >
                {editing && canEdit ? (
                    <Suspense
                        fallback={
                            <>
                                <div className="page-heading">
                                    <h2>{heading}</h2>
                                </div>
                                {content}
                                <p role="status">편집 도구를 불러오는 중…</p>
                            </>
                        }
                    >
                        <PageEditor
                            key={slug}
                            slug={slug}
                            heading={heading}
                            fallback={content}
                            onClose={() => setEditing(false)}
                            onSaved={() => {
                                setEditing(false);
                                setVersion((value) => value + 1);
                                setNotice('페이지를 저장했습니다.');
                            }}
                        />
                    </Suspense>
                ) : (
                    <>
                        <div className="page-heading">
                            <h2>{heading}</h2>
                        </div>
                        <p role="status">{message || notice}</p>
                        {content}
                    </>
                )}
            </EditRegion>
            {children && <div className="page-content">{children}</div>}
        </article>
    );
}

export function Field({ label, as: Control = 'input', children, ...props }) {
    return (
        <label className="field">
            {label}
            <Control {...props}>{children}</Control>
        </label>
    );
}

export function Form({ onSubmit, busy, children, ...props }) {
    return (
        <form
            {...props}
            onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                onSubmit(new FormData(form, event.nativeEvent.submitter), form);
            }}
        >
            <fieldset disabled={busy}>{children}</fieldset>
        </form>
    );
}

export function Pagination({ list, label = '목록 페이지', disabled = false }) {
    if (list.page === 1 && !list.hasNext) return null;
    return (
        <nav aria-label={label} className="pagination">
            <button
                type="button"
                disabled={disabled || list.page === 1}
                onClick={() => list.changePage(list.page - 1)}
            >
                이전
            </button>
            <span aria-current="page">{list.page}쪽</span>
            <button
                type="button"
                disabled={disabled || !list.hasNext}
                onClick={() => list.changePage(list.page + 1)}
            >
                다음
            </button>
        </nav>
    );
}

export function DeleteButton({
    onDelete,
    children = '삭제',
    disabled,
    confirmLabel = '한 번 더 눌러 삭제',
}) {
    const [armed, setArmed] = useState(false);
    return (
        <button
            type="button"
            className={armed ? 'action-confirm' : 'action-danger'}
            disabled={disabled}
            onClick={async () => {
                if (!armed) return setArmed(true);
                await onDelete();
                setArmed(false);
            }}
        >
            {armed ? confirmLabel : children}
        </button>
    );
}
