// src/components/billing/BillFeesModal.jsx
import { useState, useContext } from "react";
import api from "../../api";
import { AdminDataContext } from "../../contexts/AdminDataContext";

const fieldClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";

export default function BillFeesModal({ bill, feeItem = null, onClose }) {
  const { adminData, reload } = useContext(AdminDataContext);
  const fees = adminData?.fee_types ?? [];
  const affiliates = adminData?.affiliates ?? [];

  // ----------------------------
  // State
  // ----------------------------
  const [feeTypeId, setFeeTypeId] = useState(
    String(feeItem?.fee_type?.id ?? feeItem?.fee_type ?? "")
  );
  const [bookingGuestId, setBookingGuestId] = useState(
    String(feeItem?.booking_guest ?? "")
  );
  const [description, setDescription] = useState(feeItem?.description || "");
  const [baseAmount, setBaseAmount] = useState(feeItem?.base_amount || 0);
  const [discount, setDiscount] = useState(feeItem?.discount_amount || 0);
  const [affiliateId, setAffiliateId] = useState(
    String(feeItem?.affiliate ?? "")
  );
  const [commissionType, setCommissionType] = useState(
    feeItem?.affiliate_commission_type || "full_amount"
  );
  const [commissionRate, setCommissionRate] = useState(
    feeItem?.affiliate_commission_rate ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const finalAmount = Math.max(baseAmount - discount, 0);
  const bookingGuests = bill.booking_guests ?? [];
  const selectedAffiliate = affiliates.find(
    (affiliate) => String(affiliate.id) === affiliateId
  );

  // ----------------------------
  // Handlers
  // ----------------------------
  const handleSave = async () => {
    if (
      affiliateId &&
      commissionType === "percentage" &&
      commissionRate === "" &&
      selectedAffiliate?.default_commission_rate == null
    ) {
      setError("Set a default commission rate for the affiliate or enter an item rate.");
      return;
    }

    const payload = {
      bill: bill.id,
      item_type: "fee",
      fee_type: feeTypeId || null,
      booking_guest: bookingGuestId || null,
      description,
      base_amount: Number(baseAmount),
      discount_amount: Number(discount),
      affiliate: affiliateId ? Number(affiliateId) : null,
      affiliate_commission_type: affiliateId ? commissionType : "full_amount",
      affiliate_commission_rate: affiliateId && commissionType === "percentage" &&
        commissionRate !== ""
        ? Number(commissionRate)
        : null,
    };

    setSaving(true);
    setError("");
    try {
      if (feeItem) {
        await api.put(`api/site_admin/bill-items/${feeItem.id}/`, payload);
      } else {
        await api.post("api/site_admin/bill-items/", payload);
      }
      await reload();
      onClose();
    } catch (err) {
      console.error("Failed to save bill fee:", err.response?.data || err);
      setError(
        err.response?.data?.affiliate_commission_rate?.[0] ||
        err.response?.data?.detail ||
        "Failed to save fee."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!feeItem || !window.confirm("Remove this fee from the bill?")) return;

    setSaving(true);
    setError("");
    try {
      await api.delete(`api/site_admin/bill-items/${feeItem.id}/`);
      await reload();
      onClose();
    } catch (err) {
      console.error("Failed to delete bill fee:", err.response?.data || err);
      setError(err.response?.data?.detail || "Failed to remove fee.");
    } finally {
      setSaving(false);
    }
  };

  const isReadOnly = Boolean(feeTypeId); // read-only if a FeeType is selected

  // ----------------------------
  // Render
  // ----------------------------
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-gray-800 shadow-2xl dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">
            {feeItem ? "Edit Fee" : "Add Fee"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-white"
            aria-label="Close fee dialog"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        {/* Form */}
        <div className="flex flex-col gap-3">
          {/* Fee Type */}
          <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Fee Type</label>
          {fees.length === 0 ? (
            <div className="text-sm text-gray-500 dark:text-gray-400">Loading fee types...</div>
          ) : (
            <select
              value={feeTypeId}
              onChange={(e) => {
                const nextFeeTypeId = e.target.value;
                setFeeTypeId(nextFeeTypeId);
                const selected = fees.find((f) => String(f.id) === nextFeeTypeId);
                if (selected) {
                  setDescription(selected.name);
                  setBaseAmount(Number(selected.default_amount));
                  setDiscount(0);
                  setAffiliateId(
                    selected.default_affiliate == null
                      ? ""
                      : String(selected.default_affiliate)
                  );
                  setCommissionType("full_amount");
                  setCommissionRate("");
                } else if (!feeItem) {
                  setDescription("");
                  setBaseAmount(0);
                  setDiscount(0);
                }
              }}
              className={fieldClass}
            >
              <option value="">Custom / No Type</option>
              {fees.map((f) => (
                <option key={f.id} value={String(f.id)}>
                  {f.name} (₱{f.default_amount})
                </option>
              ))}
            </select>
          )}

          <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Attach to Guest (optional)</label>
          <select
            value={bookingGuestId}
            onChange={(e) => setBookingGuestId(e.target.value)}
            className={fieldClass}
          >
            <option value="">None (Bill-wide fee)</option>
            {bookingGuests.map((guest) => (
              <option key={guest.id} value={String(guest.id)}>
                {guest.full_name}
              </option>
            ))}
          </select>

          <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
            Affiliate <span className="font-normal text-gray-500">(optional)</span>
          </label>
          <select
            value={affiliateId}
            onChange={(event) => {
              const nextAffiliateId = event.target.value;
              setAffiliateId(nextAffiliateId);
              setCommissionType("full_amount");
              setCommissionRate("");
            }}
            className={fieldClass}
          >
            <option value="">No affiliate</option>
            {affiliates
              .filter((affiliate) =>
                affiliate.is_active || String(affiliate.id) === affiliateId
              )
              .map((affiliate) => (
                <option key={affiliate.id} value={String(affiliate.id)}>
                  {affiliate.name}{!affiliate.is_active ? " (inactive)" : ""}
                </option>
              ))}
          </select>
          {feeTypeId && (
            <p className="-mt-2 text-xs text-gray-500 dark:text-gray-400">
              The fee type's default affiliate is preselected. You can change it for this bill item.
            </p>
          )}
          {affiliateId && (
            <>
              <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                Commission calculation
              </label>
              <select
                value={commissionType}
                onChange={(event) => {
                  const nextType = event.target.value;
                  setCommissionType(nextType);
                  setCommissionRate(nextType === "percentage"
                    ? selectedAffiliate?.default_commission_rate ?? ""
                    : "");
                }}
                className={fieldClass}
              >
                <option value="full_amount">Full item amount</option>
                <option value="percentage">Percentage commission</option>
              </select>
              {commissionType === "percentage" && (
                <>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-200">
                    Item commission rate (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={commissionRate}
                    onChange={(event) => setCommissionRate(event.target.value)}
                    placeholder={selectedAffiliate?.default_commission_rate != null
                      ? `Default ${selectedAffiliate.default_commission_rate}%`
                      : "Enter a rate"}
                    className={fieldClass}
                  />
                </>
              )}
            </>
          )}

          {/* Description */}
          <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={fieldClass}
            readOnly={isReadOnly}
          />

          {/* Base Amount */}
          <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Base Amount</label>
          <input
            type="number"
            value={baseAmount}
            onChange={(e) => setBaseAmount(Number(e.target.value))}
            className={fieldClass}
            readOnly={isReadOnly}
          />

          {/* Discount */}
          <label className="text-sm font-medium text-gray-700 dark:text-gray-200">Discount</label>
          <input
            type="number"
            value={discount}
            onChange={(e) => setDiscount(Number(e.target.value))}
            className={fieldClass}
          />

          {/* Final Amount */}
          <div className="text-right font-semibold text-[var(--accent)]">Final: ₱{finalAmount}</div>

          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          {/* Actions */}
          <div className="mt-4 flex justify-between gap-2">
            {feeItem && (
              <button
                onClick={handleDelete}
                className="w-1/3 rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white transition hover:bg-red-700"
                disabled={saving}
              >
                Delete
              </button>
            )}
            <button
              onClick={handleSave}
              className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-bold text-white transition hover:opacity-90"
              disabled={saving}
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
