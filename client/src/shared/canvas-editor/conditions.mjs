import { refFor } from '../../../../shared/object-rules.mjs';

const newId = () =>
    'b-' +
    Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
        n.toString(16).padStart(2, '0'),
    ).join('');
function withRules(box, rules) {
    const copy = { ...box };
    if (rules.length) copy.rules = rules;
    else delete copy.rules;
    return copy;
}
// 선택 순서·겹침 순서와 무관하게 최초 연결 시에만 대상 ID를 만든다.
export function editRule(boxes, source, index, rule, target) {
    const next = boxes.slice();
    const rules = [...(boxes[source].rules || [])];
    if (!rule) rules.splice(index, 1);
    else {
        let key = rule.target;
        if (target !== undefined) {
            const box = boxes[target];
            key = refFor(box);
            if (!key) {
                key = newId();
                next[target] = { ...box, objectId: key };
            }
        }
        rules[index] = { ...rule, target: key };
    }
    next[source] = withRules(boxes[source], rules);
    return next;
}
export const isRequired = (box) => box.kind === 'button' || box.required === true;
export const removable = (boxes, selected) => selected.filter((i) => !isRequired(boxes[i]));
export function removeObjects(boxes, selected) {
    selected = removable(boxes, selected);
    const removed = new Set(selected.map((i) => refFor(boxes[i])).filter(Boolean));
    return boxes
        .filter((_, i) => !selected.includes(i))
        .map((b) =>
            b.rules
                ? withRules(
                      b,
                      b.rules.filter((r) => !removed.has(r.target)),
                  )
                : b,
        );
}
// 상자 묶음을 붙여넣으면 묶음 안의 연결은 새 사본끼리만 이어진다.
export function insertObjects(items, existing) {
    const known = new Set(existing.map(refFor));
    const replacements = new Map(items.filter((x) => x.objectId).map((x) => [x.objectId, newId()]));
    return items.map((box) => {
        const copy = { ...box };
        if (box.objectId) copy.objectId = replacements.get(box.objectId);
        if (!box.rules) return copy;
        return withRules(
            copy,
            box.rules.flatMap((rule) => {
                const target = replacements.get(rule.target) ?? rule.target;
                return replacements.has(rule.target) || known.has(target)
                    ? [{ ...rule, target }]
                    : [];
            }),
        );
    });
}
