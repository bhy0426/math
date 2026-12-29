import { popupFields } from './page-popups.mjs';
import { pageGuides } from './page-guides.mjs';
import { checkKeys, validateMargins, validateRegionLayout } from './region-layout.mjs';
import { validScroll } from './region-options.mjs';
import { validateSiteObjects } from './site-objects.mjs';
import { validateHeader } from './site-design.mjs';

// 공통 여백과 상단 디자인은 한 문서에서 같은 버전을 사용한다.
export const globalLayout = {
    slug: 'site-layout',
    title: '사이트 공통 여백',
    initial: { margins: null },
    validate(doc) {
        checkKeys(
            doc,
            { margins: null, header: undefined, objects: undefined },
            '사이트 공통 설정',
        );
        if (doc.margins !== null) checkKeys(doc.margins, { left: 0, right: 0 }, '본문 여백');
        return {
            margins: doc.margins === null ? null : validateMargins(doc.margins),
            ...(Object.hasOwn(doc, 'objects') && { objects: validateSiteObjects(doc.objects) }),
            ...(Object.hasOwn(doc, 'header') && { header: validateHeader(doc.header) }),
        };
    },
};

// 기본 영역은 원래 기능을 한 번씩만 표시한다. 숨길 수 있는 영역도 복원을 위해 문서에 남긴다.
const intro = ['intro', '페이지 안내'];
const toolbar = ['toolbar', '관리 메뉴'];
const account = {
    regions: [
        ['intro', '페이지 안내', 6],
        ['body', '입력 양식', 6],
    ],
    required: ['body'],
};
const definitions = {
    info: { regions: [intro] },
    qna: {
        regions: [
            ['qna', '질문 안내'],
            ['questions', '질문 목록', 5],
            ['answer', '질문과 답변', 7],
        ],
        required: ['questions', 'answer'],
    },
    teacher: { regions: [['profile', '강사 소개'], ['curriculum', '커리큘럼'], intro] },
    courses: {
        regions: [intro, toolbar, ['body', '강좌 목록']],
        required: ['toolbar', 'body'],
        access: 'member',
    },
    'course-detail': {
        regions: [intro, toolbar, ['summary', '강좌 소개'], ['body', '강의 목록']],
        required: ['toolbar', 'summary', 'body'],
    },
    lecture: { regions: [intro, toolbar, ['video', '강의 영상']], required: ['video'] },
    boards: {
        regions: [intro, ['list', '공지 목록', 5], ['detail', '공지 상세', 7]],
        required: ['list', 'detail'],
        access: 'member',
    },
    inbox: {
        regions: [intro, ['compose', '쪽지 보내기'], ['body', '받은 쪽지']],
        required: ['body'],
        managerRegions: ['compose'],
    },
    profile: {
        regions: [intro, ['body', '회원 정보', 6], ['social', '소셜 계정 연결', 6]],
        required: ['body'],
    },
    login: account,
    register: account,
    reset: account,
    'search-guide': {
        regions: [['heading', '검색 제목'], intro, ['filters', '검색 분류'], ['body', '검색 결과']],
        required: ['body'],
    },
    'manage-members': { regions: [intro, ['body', '회원 관리']], required: ['body'] },
    'manage-groups': { regions: [intro, ['body', '회원 그룹']], required: ['body'] },
    'manage-messages': { regions: [intro, ['body', '쪽지 발송']], required: ['body'] },
    'manage-signup': {
        regions: [intro, ['links', '설정 메뉴'], ['body', '가입·로그인 설정']],
        required: ['links', 'body'],
    },
};

function defineLayout(
    page,
    { regions, required = [], access = pageGuides[page].access, managerRegions = [] },
) {
    const title = pageGuides[page].title + ' 배치';
    const names = Object.fromEntries(regions);
    const defaultLayout = regions.map(([id, , width = 12]) => ({ id, width, height: 0 }));
    const schema = {
        slug: page + '-layout',
        label: title,
        requiredIds: Object.keys(names),
        validateBase({ id, hidden, audience }) {
            if (hidden && required.includes(id))
                throw new Error(names[id] + ' 영역은 숨길 수 없습니다.');
            if (audience !== undefined && audience !== 'all')
                throw new Error('자유 영역에서만 표시 대상을 지정할 수 있습니다.');
        },
    };
    return {
        slug: page + '-layout',
        title,
        access,
        names,
        required,
        managerRegions,
        defaultLayout,
        initial: { layout: defaultLayout },
        library: { slug: page + '-library', schema },
        validate(doc) {
            checkKeys(doc, { layout: [], margins: null, headerScroll: null, popups: [] }, title);
            const layout = validateRegionLayout(doc.layout, schema);
            return {
                layout,
                ...popupFields(doc),
                ...(Object.hasOwn(doc, 'margins') && { margins: validateMargins(doc.margins) }),
                ...(Object.hasOwn(doc, 'headerScroll') && {
                    headerScroll: validScroll(doc.headerScroll),
                }),
            };
        },
    };
}

export const pageLayouts = Object.fromEntries(
    Object.entries(definitions).map(([page, definition]) => [page, defineLayout(page, definition)]),
);
