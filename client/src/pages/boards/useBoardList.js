import { useEffect, useState } from 'react';
import { useResource } from '../../shared/hooks';

export default function useBoardList() {
    const [cursors, setCursors] = useState(['start']);
    const [revision, setRevision] = useState(0);
    const page = cursors.length;
    const resource = useResource(
        '/boards?page=' + page + '&cursor=' + encodeURIComponent(cursors.at(-1)),
        revision,
    );
    const pagination = resource.data?.pagination;
    const isEmpty = pagination?.count === 0;
    const restarted = pagination?.restarted === true;
    useEffect(() => {
        if (restarted) setCursors(['start']);
        else if (isEmpty && page > 1) setCursors((previous) => previous.slice(0, -1));
    }, [restarted, isEmpty, page]);

    return {
        ...resource,
        page: restarted ? 1 : page,
        hasNext: !restarted && Boolean(pagination?.nextCursor),
        changePage(next) {
            if (next === page - 1 && page > 1) setCursors(cursors.slice(0, -1));
            if (next === page + 1 && pagination?.nextCursor)
                setCursors([...cursors, pagination.nextCursor]);
        },
        reload() {
            setCursors(['start']);
            setRevision((value) => value + 1);
        },
    };
}
