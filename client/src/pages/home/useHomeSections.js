import { useEffect, useState } from 'react';
import { api } from '../../shared/api';
import { canEditPage } from '../../shared/components';
import { useResource } from '../../shared/hooks';
import { homeRequest } from './regions.mjs';

const path = '/pages/home-sections';

// 영역 편집과 배치 편집은 같은 메인 문서의 버전을 사용한다.
export default function useHomeSections(user) {
    const scope = user?.id ?? 'guest';
    const { data, error, reload } = useResource(user ? path : path + '?preview=1', scope);
    const [saved, setSaved] = useState(null);
    const [saving, setSaving] = useState(false);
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

    async function saveSections(sections) {
        setSaving(true);
        try {
            const result = await api('PUT', path, homeRequest(sections, current.revision));
            const page = { sections: JSON.parse(result.content), revision: result.revision };
            setSaved({ scope, page });
            return page;
        } finally {
            setSaving(false);
        }
    }

    return { current, error, reload, saving, saveSections };
}
