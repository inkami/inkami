import { useTranslation } from 'react-i18next';
import Modal from '../../common/Modal';
import { FC } from 'react';

interface KeyboardShortcutsModalProps {
    isOpen: boolean;
    onClose: () => void;
    shortcuts: { key: string; description: string }[];
}

const KeyboardShortcutsModal: FC<KeyboardShortcutsModalProps> = ({
    isOpen,
    onClose,
    shortcuts,
}) => {
    const { t } = useTranslation(['reader']);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={t('reader:keyboard_shortcuts')}>
            <table className="table w-full border-collapse">
                <thead>
                    <tr>
                        <th className="text-left font-semibold pb-2">Key</th>
                        <th className="text-left font-semibold pb-2">Action</th>
                    </tr>
                </thead>
                <tbody className="[&>tr>*]:py-1">
                    {shortcuts.map((shortcut) => (
                        <tr key={shortcut.key}>
                            <td>
                                <span className="settings-card-bg font-mono px-2 py-0.5 rounded-md">
                                    {shortcut.key}
                                </span>
                            </td>
                            <td>{shortcut.description}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Modal>
    );
};

export default KeyboardShortcutsModal;
