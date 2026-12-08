// Gives lot, loteo and prospect deletions their shared confirmation copy.
import ConfirmModal from './ConfirmModal';

export default function DeleteEntityDialog({ title, entityName, children, ...dialogProps }) {
  // Keep deletion confirmations in the same part of the page as their original dialogs.
  return (
    <ConfirmModal
      {...dialogProps}
      inline
      title={title}
      message={<>Estás a punto de eliminar <strong>"{entityName}"</strong>. Esta acción no se puede deshacer.</>}
    >
      {children}
    </ConfirmModal>
  );
}
