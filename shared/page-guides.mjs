// 화면별 안내 원고. 본문을 발행한 뒤에는 관리자가 저장한 내용이 우선한다.
// 권한은 서버에서 확인한다. 명단·질문·영상 등의 실데이터는 각 기능의 API만 사용한다.
export const pageGuides = {
    info: {
        title: '학원 소개',
        heading: '띵수학 정다움 연구실',
        text: [
            '수능 수학의 개념을 정리하고, 기출문제의 어떤 조건이 풀이의 실마리가 되는지 함께 살펴봅니다.',
            '수업 후에는 개념 영상으로 복습하고, 다시 풀어도 막히는 문제는 선생님께 질문하세요.',
        ],
        link: ['/info/teacher', '강사와 커리큘럼 보기'],
    },
    teacher: {
        title: '수업 안내',
        heading: '수업을 마친 뒤에는',
        text: [
            '오늘 배운 개념을 떠올리며 문제를 다시 풀어 보세요. 헷갈리는 부분은 복습 영상에서 확인하고, 풀리지 않는 문제는 풀이 과정과 함께 질문해 주세요.',
        ],
        link: ['/info#qna', '질문하러 가기'],
    },
    qna: {
        title: '질문과 답변',
        text: [
            '교재명과 쪽수, 문제 번호를 먼저 적어 주세요. 예를 들어 “이차함수의 최댓값을 구할 때 꼭짓점이 구간 밖에 있으면 어느 값을 비교하나요?”처럼 막힌 부분을 알려 주세요.',
        ],
    },
    courses: {
        title: '강좌 목록',
        heading: '수업에서 배운 내용을 다시 보고 싶다면',
        text: [
            '수강 중인 강좌를 선택하고, 복습할 강의를 찾아보세요. 찾는 수업이 없으면 로그인한 계정과 수강 기간을 확인해 주세요.',
        ],
        link: ['/info#qna', '수강 관련 질문하기'],
    },
    'course-detail': {
        title: '강의 목록 안내',
        access: 'member',
        text: [
            '강의 제목으로 원하는 차시를 찾아보세요. 같은 강좌 안에서도 시청할 수 있는 강의와 기간은 학생마다 다를 수 있어요.',
        ],
    },
    lecture: {
        title: '강의 시청',
        access: 'member',
        text: [
            '풀이가 이해되지 않는다면 영상의 분·초와 문제 번호를 적어 두세요. 질문에 함께 남기면 어느 대목인지 바로 확인할 수 있어요.',
        ],
        link: ['/info#qna', '질문과 답변'],
    },
    boards: {
        title: '공지사항',
        text: [
            '상단에 고정된 공지는 먼저 읽어 주세요. 지난 안내는 제목으로 찾고, 본문에 나온 단어는 상단 통합 검색에서 찾아보세요.',
        ],
    },
    inbox: {
        title: '쪽지함',
        access: 'member',
        text: [
            '학원에서 보낸 쪽지와 공지 알림을 확인하세요. 읽은 알림을 지워도 공지사항의 원문은 남아 있어요.',
        ],
        link: ['/boards', '공지사항 보기'],
    },
    profile: {
        title: '내 정보',
        access: 'member',
        text: [
            '수업에 사용하는 계정의 회원 정보를 확인하고, 변경한 내용은 저장해 주세요. 다른 계정으로 로그인하면 보이는 강좌가 달라질 수 있어요.',
        ],
    },
    login: {
        title: '로그인',
        text: [
            '수강 신청에 사용한 계정으로 로그인해 주세요. 처음 오셨다면 회원가입 후 학원의 승인을 기다려 주세요.',
        ],
    },
    register: {
        title: '회원가입',
        text: [
            '수업에 사용할 계정으로 가입을 신청하세요. 이미 가입했다면 처음 사용한 계정으로 로그인해 주세요.',
        ],
    },
    reset: {
        title: '비밀번호 찾기',
        text: [
            '내 정보에서 미리 연결해 둔 계정으로 본인을 확인한 뒤, 새 비밀번호를 설정해 주세요.',
        ],
    },
    'search-guide': {
        title: '검색 도움말',
        text: [
            '강사 이름이나 단원명으로 검색해 보세요. 결과가 적다면 “이차함수의 그래프” 대신 “이차함수”처럼 짧게 입력해 보세요.',
        ],
    },
    'manage-members': {
        title: '회원 관리',
        access: 'manager',
        text: [
            '가입 신청을 확인하고 학생을 승인하세요. 강의 시청 권한을 줄 때는 해당 학생의 수업과 시청 기간을 함께 확인하세요.',
        ],
    },
    'manage-groups': {
        title: '회원 그룹',
        access: 'manager',
        text: [
            '반별로 그룹을 만들고 수강생을 배정하세요. 여러 학생의 시청 권한을 한 번에 설정하거나 반별로 쪽지를 보낼 수 있어요.',
        ],
    },
    'manage-messages': {
        title: '쪽지 발송',
        access: 'manager',
        text: [
            '개별 수강생, 그룹, 전체 수강생 중 받는 대상을 고르세요. 여러 그룹에 속한 학생에게도 같은 쪽지는 한 번만 전달됩니다.',
        ],
    },
    'manage-signup': {
        title: '가입·로그인 설정',
        access: 'manager',
        text: [
            '학생에게 보여 줄 안내문과 사용할 로그인 수단을 설정하세요. 로그인 방법을 끄기 전에는 기존 회원이 다른 방법으로 접속할 수 있는지 확인하세요.',
        ],
    },
};

// 사용자가 입력한 HTML은 이 함수에 넣지 않는다. 기본 글도 일반 편집 블록으로 연다.
export function guideContent(slug) {
    if (!Object.hasOwn(pageGuides, slug)) return '';
    const { heading, text, link } = pageGuides[slug];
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
