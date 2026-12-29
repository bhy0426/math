// 문서에는 실행 코드나 CSS 선택자를 저장하지 않는다. 참조 범위는 한 캔버스다.
export const ruleLimit = 12;
const nativeKey = /^p-[a-z][a-z0-9-]{0,39}$/;
const boxKey = /^b-[a-f0-9]{24}$/;
export const refFor = (item) => (item.part ? 'p-' + item.part : item.objectId);
export function validateObjectRules(item, part) {
    const { objectId, startHidden, rules } = item;
    if (objectId !== undefined && (part || typeof objectId !== 'string' || !boxKey.test(objectId)))
        throw new Error('객체 식별자를 확인하세요.');
    if (startHidden !== undefined && typeof startHidden !== 'boolean')
        throw new Error('처음 표시 상태를 확인하세요.');
    if (rules === undefined) return;
    if (!Array.isArray(rules) || !rules.length || rules.length > ruleLimit)
        throw new Error('객체 조건은 최대 ' + ruleLimit + '개입니다.');
    const visited = new Set();
    for (const rule of rules) {
        if (
            !rule ||
            typeof rule !== 'object' ||
            Array.isArray(rule) ||
            Object.keys(rule).length !== 3 ||
            !['event', 'effect', 'target'].every((key) => Object.hasOwn(rule, key)) ||
            !['click', 'hover'].includes(rule.event) ||
            !['show', 'hide', 'toggle'].includes(rule.effect) ||
            typeof rule.target !== 'string' ||
            !(nativeKey.test(rule.target) || boxKey.test(rule.target)) ||
            rule.target === (part ? 'p-' + part : objectId)
        )
            throw new Error('표시할 대상과 조건을 확인하세요.');
        const key = rule.event + '/' + rule.target;
        if (visited.has(key)) throw new Error('한 대상에 같은 조건을 두 번 설정할 수 없습니다.');
        visited.add(key);
    }
}
export function applyVisibility(visible, effect) {
    return effect === 'toggle' ? !visible : effect === 'show';
}
