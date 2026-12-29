// 문서 키와 유효성 검사는 해당 페이지가 정한다. 저장·충돌 처리는 공통이다.
export function layoutPath({ slug }) {
    return '/pages/' + encodeURIComponent(slug);
}

export function layoutRequest({ title, validate }, sections, revision) {
    return { title, content: JSON.stringify(validate(sections)), revision, status: 'publish' };
}

export function compareSections(base, mine, latest, units) {
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const changes = [];
    for (const [name, ...keys] of [...units, ['팝업창', 'popups']]) {
        const values = (doc) => keys.map((key) => doc[key]);
        const local = values(mine);
        const remote = values(latest);
        if (same(local, remote)) continue;
        const side = same(local, values(base))
            ? 'latest'
            : same(remote, values(base))
              ? 'mine'
              : null;
        changes.push({ name, keys, side });
    }
    return changes;
}

export function mergeSections(latest, mine, changes, choices, validate) {
    const result = { ...latest };
    for (const { name, keys, side } of changes) {
        const choice = side ?? choices[name];
        if (!choice) return null;
        if (choice === 'mine') {
            for (const key of keys) {
                if (Object.hasOwn(mine, key)) result[key] = mine[key];
                else delete result[key];
            }
        }
    }
    return validate(result);
}
