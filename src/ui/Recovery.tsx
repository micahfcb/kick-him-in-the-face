import { Modal } from "./Modal.tsx";

/** The one recovery dialog. A load can retry in place; a crash reloads the page. */
export function Recovery({
  message,
  onRetry = () => location.reload(),
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <Modal title="QUICK PIT STOP" onClose={onRetry}>
      <p>{message}</p>
      <button className="btn-primary" onClick={onRetry}>
        TRY AGAIN
      </button>
    </Modal>
  );
}
