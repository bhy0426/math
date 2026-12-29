// 화면별 안내 원고. 본문을 발행한 뒤에는 관리자가 저장한 내용이 우선한다.
// 권한은 서버에서 확인한다. 명단·질문·영상 등의 실데이터는 각 기능의 API만 사용한다.
export const pageGuides = {
    info: {
        title: '학원 소개',
        heading: '띵수학 정다움 연구실',
        text: [
            '수능 수학의 개념을 정리하고, 기출문제의 어떤 조건이 풀이의 실마리가 되는지 함께 살펴봅니다.',
        ],
        link: ['/info/teacher', '강사와 커리큘럼 보기'],
    },
    teacher: {
        title: '수업 안내',
        help: '수업 관련 질문은 Q&A에서 받습니다.',
        link: ['/info/qna', '질문하러 가기'],
    },
    qna: { title: '질문과 답변', help: '비공개 질문은 작성자와 관리자만 볼 수 있습니다.' },
    courses: {
        title: '강좌 목록',
        help: '강좌가 보이지 않으면 수강 기간과 시청 권한을 확인하세요.',
        link: ['/info/qna', '수강 문의'],
    },
    'course-detail': {
        title: '강의 목록 안내',
        access: 'member',
        help: '같은 강좌 안에서도 강의별로 시청 기간이 다를 수 있습니다.',
    },
    lecture: {
        title: '강의 시청',
        access: 'member',
        help: '질문에 강의명과 재생 시각을 함께 적으면 해당 장면을 찾기 쉽습니다.',
        link: ['/info/qna', '질문하기'],
    },
    boards: {
        title: '공지사항',
        help: '공지 제목은 여기서, 본문은 상단 통합 검색에서 찾을 수 있습니다.',
    },
    inbox: {
        title: '쪽지함',
        access: 'member',
        help: '쪽지를 삭제해도 공지 원문은 남습니다.',
        link: ['/boards', '공지사항 보기'],
    },
    profile: {
        title: '내 정보',
        access: 'member',
        help: '연결한 카카오·구글 계정으로 비밀번호를 재설정할 수 있습니다.',
    },
    login: { title: '로그인' },
    register: { title: '회원가입', help: '가입 신청 후 학원에서 승인하면 로그인할 수 있습니다.' },
    reset: {
        title: '비밀번호 찾기',
        help: '내 정보에 연결한 계정으로 인증하면 5분 동안 새 비밀번호를 설정할 수 있습니다.',
    },
    'search-guide': {
        title: '검색 도움말',
        help: '검색 결과가 적으면 단원명이나 강사 이름만 입력해 보세요.',
    },
    'manage-members': {
        title: '회원 관리',
        access: 'manager',
        help: '승인하면 로그인할 수 있습니다. 강의 시청 권한은 별도로 지정합니다. 비고는 관리자에게만 보입니다.',
    },
    'manage-groups': {
        title: '회원 그룹',
        access: 'manager',
        help: '그룹에 시청 권한을 일괄 적용하거나 그룹별로 쪽지를 보낼 수 있습니다.',
    },
    'manage-messages': {
        title: '쪽지 발송',
        access: 'manager',
        help: '승인된 수강생만 받습니다. 여러 그룹에 포함돼도 한 번만 발송됩니다.',
    },
    'manage-signup': {
        title: '가입·로그인 설정',
        access: 'manager',
        help: '아이디 설정은 일반 회원에게만 적용됩니다. 관리자 전용 아이디 로그인은 항상 열려 있습니다. 회원의 마지막 로그인 수단은 끌 수 없습니다.',
    },
};

// 사용자가 입력한 HTML은 이 함수에 넣지 않는다. 기본 글도 일반 편집 블록으로 연다.
export function guideContent(slug) {
    if (!Object.hasOwn(pageGuides, slug)) return '';
    const { heading, text, link } = pageGuides[slug];
    if (!text) return '';
    const blocks = [];
    if (heading)
        blocks.push(
            `<!-- wp:heading {"level":3} -->\n<h3 class="wp-block-heading">${heading}</h3>\n<!-- /wp:heading -->`,
        );
    function paragraph(body) {
        return `<!-- wp:paragraph -->\n<p>${body}</p>\n<!-- /wp:paragraph -->`;
    }
    blocks.push(...text.map(paragraph));
    if (link) blocks.push(paragraph(`<a href="${link[0]}">${link[1]}</a>`));
    return blocks.join('\n\n');
}
