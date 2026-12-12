// 상단 관리 메뉴와 관리 화면이 같은 항목·설정 규칙을 사용한다.
export const messageTab = { id: 'messages', label: '쪽지 발송' };
const tabs = [
    { id: 'members', label: '회원 관리' },
    { id: 'groups', label: '회원 그룹' },
    messageTab,
    { id: 'signup', label: '가입·로그인 설정' },
];
const defaultTabId = 'members';

export function managerNavigation(tabId = defaultTabId) {
    return {
        items: tabs,
        active: tabs.find((tab) => tab.id === tabId),
        fallback: tabs.find((tab) => tab.id === defaultTabId),
    };
}

export function managerTabPath(tab) {
    return '/manager?tab=' + tab.id;
}
