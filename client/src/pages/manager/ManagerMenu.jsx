import DropdownMenu from '../../shared/DropdownMenu';
import { managerTabPath } from './navigation';

export default function ManagerMenu({ manager, managing }) {
    const items = manager.items.map((tab) => ({ label: tab.label, to: managerTabPath(tab) }));
    return (
        <DropdownMenu
            label="학원 관리"
            items={items}
            activeTo={managing && manager.active ? managerTabPath(manager.active) : null}
        />
    );
}
