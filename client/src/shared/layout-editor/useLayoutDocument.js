import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { canEditPage } from '../components';
import { useResource } from '../hooks';
import { layoutPath, layoutRequest, compareSections } from './layout-document.mjs';
import { useLayoutConfig } from './useLayoutState';

// 영역 편집과 배치 편집은 같은 페이지 문서의 버전을 사용한다.
export default function useLayoutDocument(user) {
    const config = useLayoutConfig();
    const path = layoutPath(config);
    const scope = user?.id ?? 'guest';
    const { data, error, reload } = useResource(user ? path : path + '?preview=1', scope);
    const [saved, setSaved] = useState(null);
    const [saving, setSaving] = useState(false);
    const [review, setReview] = useState(null);
    const stale = useRef(null);
    const current = canEditPage(user) && saved?.scope === scope ? saved.page : data;

    // 다른 탭에서 그룹 배정이 바뀌면 복귀할 때 허용된 영역을 다시 받는다.
    useEffect(() => {
        if (canEditPage(user)) return;
        function refresh() {
            if (document.visibilityState === 'visible') reload();
        }
        document.addEventListener('visibilitychange', refresh);
        return () => document.removeEventListener('visibilitychange', refresh);
    }, [user, reload]);

    // 충돌한 버전으로 재시도하지 않는다. 검토 중에 다른 사람이 저장해도 같은 절차를 거친다.
    async function saveSections(sections) {
        setSaving(true);
        let base = current;
        try {
            while (true) {
                const request = layoutRequest(config, sections, base.revision);
                if (stale.current !== base) {
                    try {
                        const result = await api('PUT', path, request);
                        return accept(result);
                    } catch (error) {
                        if (error.status !== 409) throw error;
                        stale.current = current;
                    }
                }
                const result = await api('GET', path + '/edit', undefined, {
                    privateRequest: true,
                });
                const latest = JSON.parse(result.content);
                const mine = JSON.parse(request.content);
                const changes = compareSections(base.sections, mine, latest, config.units);
                if (!changes.length) return accept(result, true);
                sections = await new Promise((resolve) =>
                    setReview({ changes, mine, latest, base: base.sections, resolve }),
                );
                setReview(null);
                if (!sections) return null;
                if (JSON.stringify(sections) === JSON.stringify(latest))
                    return accept(result, true);
                base = { sections: latest, revision: result.revision };
            }
        } finally {
            setSaving(false);
        }
    }

    function accept(result, loaded = false) {
        const page = { sections: JSON.parse(result.content), revision: result.revision };
        stale.current = null;
        setSaved({ scope, page });
        return { ...page, loaded };
    }

    return { current, error, reload, saving, saveSections, review };
}
