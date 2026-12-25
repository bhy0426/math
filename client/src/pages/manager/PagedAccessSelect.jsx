import { useEffect, useState } from 'react';
import { Field, Pagination } from '../../shared/components';
import { usePagedResource } from '../../shared/hooks';

export function useAccessOptions(url, key, selectFirst = false) {
    const list = usePagedResource(url);
    const items = list.data?.[key] ?? [];
    const first = selectFirst ? items[0] : undefined;
    const [choice, setChoice] = useState(null);
    const selected = choice?.url === url ? choice.item : first;

    useEffect(() => {
        if (first) setChoice((current) => (current?.url === url ? current : { url, item: first }));
    }, [first, url]);

    return {
        list,
        items,
        selected,
        choose: (item) => setChoice({ url, item }),
    };
}

export default function PagedAccessSelect({
    label,
    paginationLabel,
    options,
    placeholder,
    disabled,
}) {
    const { list, items, selected, choose } = options;
    // Keep the selected option visible when it belongs to another page.
    const visible =
        selected && !items.some((item) => item.id === selected.id) ? [selected, ...items] : items;
    return (
        <div className="access-picker">
            <Field
                label={label}
                as="select"
                value={selected?.id ?? ''}
                disabled={disabled}
                onChange={(event) =>
                    choose(visible.find((item) => String(item.id) === event.target.value))
                }
            >
                {placeholder && <option value="">{placeholder}</option>}
                {visible.map((item) => (
                    <option key={item.id} value={item.id}>
                        {item.title}
                    </option>
                ))}
            </Field>
            <Pagination list={list} label={paginationLabel} disabled={disabled} />
        </div>
    );
}
