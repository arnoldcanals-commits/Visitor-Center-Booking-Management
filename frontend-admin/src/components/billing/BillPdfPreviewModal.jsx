// src/components/billing/BillPdfPreviewModal.jsx
export default function BillPdfPreviewModal({ pdfUrl, onClose }) {
  if (!pdfUrl) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-gray-950/70 p-3 backdrop-blur-sm sm:p-6">
      <div className="flex h-[90vh] w-[90%] max-w-4xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-gray-800 shadow-2xl dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">

        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-800">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-50">Bill PDF Preview</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
            aria-label="Close"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        {/* PDF Viewer */}
        <div className="flex-1 overflow-hidden">
          <iframe
            src={pdfUrl}
            title="Bill PDF"
            className="w-full h-full border-none"
          />
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 border-t border-gray-200 bg-gray-50 px-4 py-2 dark:border-gray-700 dark:bg-gray-800">
          <a
            href={pdfUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-semibold text-[var(--accent)] underline"
          >
            Open in New Tab
          </a>
          <button
            onClick={onClose}
            className="rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-white transition hover:opacity-90"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
