import { defaultTeacherProfile } from '../../../shared/teacher-profile.mjs';
import { introLinks, loginHref, siteName } from './site-navigation';
import { useResource } from './hooks';

// 미리보기와 전체 검색이 같은 요청 주소, 분류, 이동 경로를 사용한다.
export function searchPath(term, type = 'all', page = 1) {
    return '/pages/search?' + new URLSearchParams({ q: term, type, page });
}

export const categories = {
    courses: { label: '강좌', to: (row) => '/courses/' + row.id },
    lectures: { label: '강의', to: (row) => `/courses/${row.course_id}/lectures/${row.id}` },
    boards: { label: '공지사항', to: (row) => '/boards?boardId=' + row.id },
    questions: { label: 'Q&A', to: (row) => '/info?questionId=' + row.id + '#qna' },
};

// 홈페이지에 고정된 소개 메뉴는 강좌가 개설되기 전에도 찾을 수 있다.
export function useIntroMatches(term) {
    const { data } = useResource(term ? '/pages/teacher-profile' : null);
    if (!term) return [];
    const teacherName = data?.profile?.name ?? defaultTeacherProfile.name;
    const normalize = (text) => text.replaceAll(' ', '').toLowerCase();
    const keyword = normalize(term);
    // '정다움'은 학원 이름에도 포함되어 있어, 화면에 이름이 보이는 강사 소개부터 보여 준다.
    const direct = [];
    const related = [];
    for (const { to, label } of introLinks) {
        const title = to === '/info/teacher' ? teacherName + ' 선생님 소개' : label;
        const alias = to === '/info' ? siteName : to === '/info#qna' ? '질문 답변' : label;
        if (normalize(title).includes(keyword)) direct.push({ to, title });
        else if (normalize(alias).includes(keyword)) related.push({ to, title });
    }
    return [...direct, ...related];
}

export function resultHref(kind, row, term) {
    return row.id ? categories[kind].to(row) : loginHref(term);
}

// HTML을 조립하지 않고 검색어 주변만 강조한다.
export function Match({ text, term, excerpt = false }) {
    const index = text.toLowerCase().indexOf(term.toLowerCase());
    if (index < 0) return text;
    const start = excerpt ? Math.max(0, index - 22) : 0;
    const end = index + term.length;
    return (
        <>
            {start > 0 && '…'}
            {text.slice(start, index)}
            <mark>{text.slice(index, end)}</mark>
            {text.slice(end)}
        </>
    );
}
