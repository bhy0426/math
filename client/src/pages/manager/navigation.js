// 상단 관리 메뉴와 관리 화면이 같은 항목·설정 규칙을 사용한다.
const tabs = [
    { id: 'members', label: '회원 관리' },
    { id: 'groups', label: '회원 그룹' },
    { id: 'signup', label: '가입·로그인 설정' },
    { id: 'mail', label: '메일 관리', requiresEmail: true },
    { id: 'broadcasts', label: '메일 발송', requiresEmail: true },
];
const defaultTabId = 'members';

export function managerNavigation(emailEnabled, tabId = defaultTabId) {
    const items = tabs.filter((tab) => !tab.requiresEmail || emailEnabled);
    return {
        items,
        active: items.find((tab) => tab.id === tabId),
        fallback: items.find((tab) => tab.id === defaultTabId),
    };
}

export function managerTabPath(tab) {
    return '/manager?tab=' + tab.id;
}
