import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { useResource } from '../shared/hooks';
import { ListState, Page } from '../shared/components';
import { loginHref, searchHref } from '../shared/site-navigation';
import {
    categories,
    Match,
    resultHref,
    searchPath,
    useIntroMatches,
} from '../shared/search-results';
import BookCover from '../shared/BookCover';
import './search.css';

function IntroMatches({ links }) {
    if (!links.length) return null;
    return (
        <nav className="search-intro-links" aria-label="바로가기">
            {links.map(({ to, title }) => (
                <Link key={to} to={to}>
                    {title}
                </Link>
            ))}
        </nav>
    );
}

function Results({ kind, rows, term, all, page }) {
    const { label } = categories[kind];
    return (
        <section className="search-group" aria-label={label}>
            <div className="search-group-heading">
                <h2>{label}</h2>
                {all && rows.hasNext && <Link to={searchHref(term, kind)}>전체보기</Link>}
            </div>
            <ul className={kind === 'courses' ? 'search-courses' : 'search-rows'}>
                {rows.items.map((row, index) => (
                    <li key={row.id ?? index}>
                        <Link to={resultHref(kind, row, term)}>
                            {kind === 'courses' && <BookCover title={row.title} index={index} />}
                            <span className="search-caption">
                                {row.course && (
                                    <small>
                                        {row.course.title} · {row.position}강
                                    </small>
                                )}
                                <strong>
                                    <Match text={row.title} term={term} />
                                </strong>
                                {row.teacher && (
                                    <small>
                                        강사 <Match text={row.teacher} term={term} />
                                    </small>
                                )}
                                {row.description && (
                                    <span>
                                        <Match text={row.description} term={term} excerpt />
                                    </span>
                                )}
                                {kind !== 'courses' &&
                                    !row.title.toLowerCase().includes(term.toLowerCase()) && (
                                        <span>
                                            {kind === 'lectures'
                                                ? '강의 설명'
                                                : kind === 'questions'
                                                  ? '질문 본문 또는 답변'
                                                  : '공지 본문'}
                                            에 검색어가 있어요.
                                        </span>
                                    )}
                                {!row.id && <small>로그인하고 수강 권한 확인</small>}
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
            {!all && (page > 1 || rows.hasNext) && (
                <nav className="search-pager" aria-label={label + ' 검색 결과 페이지'}>
                    {page > 1 && <Link to={searchHref(term, kind, page - 1)}>이전</Link>}
                    <span>{page}페이지</span>
                    {rows.hasNext && <Link to={searchHref(term, kind, page + 1)}>다음</Link>}
                </nav>
            )}
        </section>
    );
}

export default function SearchPage({ term }) {
    const { user, loading } = useAuth();
    const [params] = useSearchParams();
    const kinds = user ? Object.keys(categories) : ['courses'];
    const type = kinds.includes(params.get('type')) ? params.get('type') : 'all';
    const all = type === 'all';
    const links = useIntroMatches(all ? term : '');
    const page = all ? 1 : Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
    const viewer = user ? `${user.id}:${user.canManage}` : 'guest';
    const { data, error } = useResource(loading ? null : searchPath(term, type, page), viewer);
    const found = kinds.filter((key) => data?.[key]?.items.length);
    return (
        <div className="site-results">
            <Page
                title="검색 도움말"
                slug="search-guide"
                documentTitle="통합 검색"
                regions={{
                    heading: (
                        <header className="search-heading">
                            <h1>
                                <em>‘{term}’</em> 검색 결과
                            </h1>
                            <Link to="/">메인으로</Link>
                        </header>
                    ),
                    filters: user && (
                        <nav className="search-kinds" aria-label="검색 범위">
                            {['all', ...kinds].map((key) => (
                                <Link
                                    key={key}
                                    to={searchHref(term, key)}
                                    aria-current={key === type ? 'page' : undefined}
                                >
                                    {categories[key]?.label || '전체'}
                                </Link>
                            ))}
                        </nav>
                    ),
                }}
            >
                <IntroMatches links={links} />
                {error && <p role="alert">{error}</p>}
                {!data && !error && <ListState loading>검색 중입니다.</ListState>}
                {data && !links.length && !found.length && (
                    <ListState>
                        {user
                            ? '조건에 맞는 검색 결과가 없습니다.'
                            : '검색어에 맞는 공개 강좌가 없습니다.'}
                        {page > 1 && <Link to={searchHref(term, type)}> 첫 페이지로</Link>}
                    </ListState>
                )}
                {found.map((key) => (
                    <Results
                        key={key}
                        kind={key}
                        rows={data[key]}
                        term={term}
                        all={all}
                        page={page}
                    />
                ))}
                {!user && !loading && (
                    <div className="search-invite">
                        <span>
                            로그인하면 수강 중인 강의와 공지사항, Q&amp;A까지 검색할 수 있어요.
                        </span>
                        <Link to={loginHref(term)}>로그인</Link>
                    </div>
                )}
            </Page>
        </div>
    );
}
