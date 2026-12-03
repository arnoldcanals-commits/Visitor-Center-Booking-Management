import { useContext, useState } from "react";
import { AdminBillingContext } from "../../contexts/AdminBillingContext";
import { 
  X, Calendar, User, Hash, FileText, 
  Plus, CheckCircle2, AlertCircle, FileSearch, 
  ExternalLink, Loader2, Receipt 
} from "lucide-react";
import BillItemsTable from "./BillItemsTable";
import BillFeesModal from "./BillFeesModal";
import BillPdfPreviewModal from "./BillPdfPreviewModal";
export default function BillInfoModal({ bill, onClose }) {
  const {
    billAction,
    canVerify,
    canReject,
  } = useContext(AdminBillingContext);

  const [showFeeModal, setShowFeeModal] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);

  const status = bill.status?.toLowerCase();
  const canIssueBill = status === "draft";
  const canMarkPaidBill = status === "issued";
  const hasTransactionImage = !!bill.transaction_image;

  const handleAction = async (action) => {
    setActionLoading(action);
    const payload = action === "mark-paid" ? {} : undefined;
    try {
      const success = await billAction(bill.id, action, payload);
      if (success) onClose();
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[50] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-gray-800 shadow-2xl dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/80 px-6 py-4 dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[var(--accent)]/10 p-2 text-[var(--accent)]">
              <Receipt size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight text-gray-900 dark:text-gray-50">
                Bill Details
              </h2>
              <span className="font-mono text-sm text-gray-500 dark:text-gray-400">#{bill.reference_no}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-gray-500 transition-colors hover:bg-gray-200 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
            aria-label="Close bill details"
          >
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto p-6 custom-scrollbar">
          {/* Status Ribbons */}
          <div className="mb-6 flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Current Status</span>
              <StatusBadge status={bill.status} />
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Grand Total</span>
              <div className="text-2xl font-black text-gray-900 dark:text-gray-50">₱{formatCurrency(bill.total_amount)}</div>
            </div>
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 text-sm">
            <InfoItem icon={<User size={16}/>} label="Tourist" value={bill.tourist_name || "N/A"} />
            <InfoItem icon={<Hash size={16}/>} label="Booking ID" value={bill.booking_id || "Walk-in"} />
            <InfoItem icon={<FileText size={16}/>} label="Template" value={bill.template?.name || "Standard"} />
            <InfoItem icon={<Calendar size={16}/>} label="Date Created" value={new Date(bill.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })} />
          </div>

          {/* Bill Items Section */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold uppercase tracking-wide text-gray-900 dark:text-gray-50">Breakdown</h3>
              {canIssueBill && (
                <button
                  onClick={() => setShowFeeModal(true)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] transition-colors hover:opacity-80"
                >
                  <Plus size={14} /> Add Extra Fee
                </button>
              )}
            </div>
            
            <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
              <BillItemsTable
                bill={bill}
              />
            </div>

            <div className="mt-3 flex items-center justify-between rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">
               <span className="text-gray-500 dark:text-gray-400">Base Amount</span>
               <span className="font-medium text-gray-700 dark:text-gray-200">₱{formatCurrency(bill.base_amount)}</span>
            </div>
          </div>

          {/* Quick Documents */}
          {(bill.bill_document || bill.transaction_image) && (
            <div className="flex gap-3 mb-8">
              {bill.bill_document && (
                <button
                  onClick={() => setShowPdfPreview(true)}
                  className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition-all hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  <FileSearch size={16} className="text-[var(--accent)]" /> View PDF
                </button>
              )}
              {bill.transaction_image && (
                <a
                  href={bill.transaction_image}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition-all hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  <ExternalLink size={16} className="text-emerald-500" /> Proof Image
                </a>
              )}
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4 dark:border-gray-700 dark:bg-gray-800">
          {canIssueBill && (
            <ActionButton 
              onClick={() => handleAction("issue")} 
              loading={actionLoading === "issue"}
              variant="primary"
              icon={<CheckCircle2 size={18}/>}
              label="Issue Bill"
            />
          )}

          {canMarkPaidBill && (
            <div className="flex flex-col gap-2 flex-1 min-w-[200px]">
              <ActionButton 
                onClick={() => handleAction("mark-paid")} 
                disabled={!hasTransactionImage || actionLoading === "mark-paid"}
                loading={actionLoading === "mark-paid"}
                variant="success"
                icon={<CheckCircle2 size={18}/>}
                label="Mark as Paid"
              />
              {!hasTransactionImage && (
                <div className="flex items-center gap-1 text-[11px] text-rose-500 font-medium">
                  <AlertCircle size={12}/> Needs transaction proof to proceed
                </div>
              )}
            </div>
          )}

          {canVerify(bill) && (
            <ActionButton 
              onClick={() => handleAction("verify")} 
              variant="purple"
              label="Verify Payment"
            />
          )}

          {canReject(bill) && (
            <ActionButton 
              onClick={() => handleAction("reject")} 
              variant="danger"
              label="Reject Bill"
            />
          )}
        </div>

        {/* Sub-Modals */}
        {showFeeModal && (
          <BillFeesModal
            bill={bill}
            onClose={() => setShowFeeModal(false)}
          />
        )}
        {showPdfPreview && (
          <BillPdfPreviewModal
            pdfUrl={bill.bill_document}
            onClose={() => setShowPdfPreview(false)}
          />
        )}
      </div>
    </div>
  );
}

function formatCurrency(value) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "0.00";
}

// --- Helper Components ---

function InfoItem({ icon, label, value }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-3 dark:border-gray-700 dark:bg-gray-800">
      <div className="mt-0.5 text-[var(--accent)]">{icon}</div>
      <div>
        <p className="mb-1 text-[10px] font-bold uppercase leading-none tracking-tight text-gray-500 dark:text-gray-400">{label}</p>
        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{value}</p>
      </div>
    </div>
  );
}

function ActionButton({ onClick, loading, disabled, variant, icon, label }) {
  const themes = {
    primary: "bg-[var(--accent)] hover:opacity-90 text-white shadow-gray-300 dark:shadow-gray-950/40",
    success: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200",
    danger: "bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200",
    purple: "bg-[var(--accent)] hover:opacity-90 text-white shadow-gray-300 dark:shadow-gray-950/40",
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className={`flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50 shadow-lg ${themes[variant]}`}
    >
      {loading ? <Loader2 size={18} className="animate-spin" /> : icon}
      {label}
    </button>
  );
}

function StatusBadge({ status }) {
  const normalized = status?.toLowerCase();
  const styles = {
    paid: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    issued: "bg-[var(--accent)]/10 text-[var(--accent)]",
    draft: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200",
    pending: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    overdue: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
  };
  return (
    <span className={`px-2 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider ${styles[normalized] || styles.draft}`}>
      {status}
    </span>
  );
}