import { lazy, Suspense, useEffect, useState } from 'react';
import { useAuth } from './auth';
import { useWordPressPage, WordPressContent } from './wordpress';
const PageEditor = lazy(() => import('./page-editor/PageEditor'));

// slug가 있으면 WordPress 관리자에서 같은 슬러그로 공개한 페이지의 제목과 본문을 보여 준다.
// 페이지가 없거나 WordPress에 연결할 수 없으면 코드에 적힌 제목과 fallback을 보여 준다.
export function Page({ title, slug, fallback, message, children, className = '' }) {
    const { user } = useAuth();
    const [editing, setEditing] = useState(false);
    const [version, setVersion] = useState(0);
    const [notice, setNotice] = useState('');
    const wordpress = useWordPressPage(slug, version);
    const page = wordpress.status === 'ready' ? wordpress.page : null;
    const heading = page?.title || title;
    const canEdit = Boolean(slug && user?.canManage && user?.role === 'admin');
    useEffect(() => {
        document.title = heading + ' | MathSite';
    }, [heading]);
    useEffect(() => {
        setEditing(false);
        setNotice('');
    }, [slug, canEdit]);
    const content = page ? (
        <WordPressContent html={page.html} />
    ) : (
        ['missing', 'error'].includes(wordpress.status) && fallback
    );
    return (
        <article className={`page-layout ${className}`} data-page={slug}>
            <div className="page-intro">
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
                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setNotice('');
                                        setEditing(true);
                                    }}
                                >
                                    페이지 편집
                                </button>
                            )}
                        </div>
                        <p role="status">{message || notice}</p>
                        {content}
                    </>
                )}
            </div>
            {children && <div className="page-content">{children}</div>}
        </article>
    );
}

export function Field({ label, as: Control = 'input', children, ...props }) {
    return (
        <label>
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
        <nav aria-label={label} className="section-toolbar">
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
