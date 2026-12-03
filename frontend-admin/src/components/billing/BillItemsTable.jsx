import { useContext, useState } from "react";
import api from "../../api";
import { AdminDataContext } from "../../contexts/AdminDataContext";
import { showGlobalMessage } from "../../utils/globalMessages";

export default function BillItemsTable({ bill }) {
  const { adminData, reload } = useContext(AdminDataContext);
  const [editingItemId, setEditingItemId] = useState(null);
  const [savingItemId, setSavingItemId] = useState(null);
  const [affiliateDraft, setAffiliateDraft] = useState({
    affiliate: "",
    commissionType: "full_amount",
    commissionRate: "",
  });

  const items = (adminData?.bill_items ?? []).filter(
    (item) => String(item.bill) === String(bill.id)
  );
  const affiliates = adminData?.affiliates ?? [];

  const isDraft = bill.status === "draft";

  const beginAffiliateEdit = (item) => {
    setEditingItemId(item.id);
    setAffiliateDraft({
      affiliate: item.affiliate ? String(item.affiliate) : "",
      commissionType: item.affiliate_commission_type || "full_amount",
      commissionRate: item.affiliate_commission_rate ?? "",
    });
  };

  const saveAffiliate = async (item) => {
    const affiliateId = affiliateDraft.affiliate;
    const selectedAffiliate = affiliates.find(
      (affiliate) => String(affiliate.id) === affiliateId
    );
    const hasRate = affiliateDraft.commissionRate !== "" ||
      selectedAffiliate?.default_commission_rate != null;
    if (affiliateId && affiliateDraft.commissionType === "percentage" && !hasRate) {
      showGlobalMessage(
        "Set a default commission rate for the affiliate or enter an item rate.",
        "warning"
      );
      return;
    }

    setSavingItemId(item.id);
    try {
      await api.patch(`api/site_admin/bill-items/${item.id}/`, {
        affiliate: affiliateId ? Number(affiliateId) : null,
        affiliate_commission_type: affiliateId
          ? affiliateDraft.commissionType
          : "full_amount",
        affiliate_commission_rate: affiliateId &&
          affiliateDraft.commissionType === "percentage" &&
          affiliateDraft.commissionRate !== ""
          ? Number(affiliateDraft.commissionRate)
          : null,
      });
      await reload();
      setEditingItemId(null);
    } catch (error) {
      console.error("Failed to update bill item affiliate:", error.response?.data || error);
      const detail = error.response?.data?.affiliate_commission_rate ||
        error.response?.data?.detail ||
        "Could not update this bill item's affiliate.";
      showGlobalMessage(Array.isArray(detail) ? detail.join(" ") : detail, "error", error);
    } finally {
      setSavingItemId(null);
    }
  };

  const handleDelete = async (itemId) => {
    if (!confirm("Remove this bill item?")) return;

    try {
      await api.delete(
        `api/site_admin/bill-items/${itemId}/`
      );
      await reload();
    } catch (err) {
      console.error(err);
      showGlobalMessage("Failed to remove bill item.", "error", err);
    }
  };

  if (items.length === 0) {
    return (
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        No bill items yet.
      </p>
    );
  }

  return (
    <table className="mt-3 w-full min-w-[700px] border-collapse text-xs">
      <thead className="bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200">
        <tr>
          <th className="p-2 text-left">Description</th>
          <th className="p-2 text-right">Qty</th>
          <th className="p-2 text-right">Amount</th>
          <th className="p-2 text-left">Affiliate</th>
          <th className="p-2 text-right">Earnings</th>
          <th className="w-16 p-2"></th>
        </tr>
      </thead>

      <tbody>
        {items.map((item) => (
          <tr key={item.id} className="border-t border-gray-200 text-gray-800 dark:border-gray-700 dark:text-gray-100">
            <td className="p-2">
              {item.description}
              {item.guest_name && (
                <div className="text-gray-500 dark:text-gray-400">
                  {item.guest_name}
                </div>
              )}
            </td>

            <td className="p-2 text-right">
              {item.quantity}
            </td>

            <td className="p-2 text-right">
              ₱{item.final_amount}
            </td>

            <td className="p-2">
              {editingItemId === item.id ? (
                <div className="min-w-40 space-y-2">
                  <select
                    className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-800 focus:border-[var(--accent)] dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                    value={affiliateDraft.affiliate}
                    onChange={(event) => setAffiliateDraft({
                      affiliate: event.target.value,
                      commissionType: "full_amount",
                      commissionRate: "",
                    })}
                    aria-label={`Affiliate for ${item.description}`}
                  >
                    <option value="">No affiliate</option>
                    {affiliates
                      .filter((affiliate) =>
                        affiliate.is_active || String(affiliate.id) === affiliateDraft.affiliate
                      )
                      .map((affiliate) => (
                        <option key={affiliate.id} value={String(affiliate.id)}>
                          {affiliate.name}{!affiliate.is_active ? " (inactive)" : ""}
                        </option>
                      ))}
                  </select>
                  {affiliateDraft.affiliate && (
                    <>
                      <select
                        className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-800 focus:border-[var(--accent)] dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                        value={affiliateDraft.commissionType}
                        onChange={(event) => setAffiliateDraft((current) => ({
                          ...current,
                          commissionType: event.target.value,
                          commissionRate: event.target.value === "percentage"
                            ? affiliates.find((affiliate) =>
                              String(affiliate.id) === current.affiliate
                            )?.default_commission_rate ?? ""
                            : "",
                        }))}
                        aria-label="Commission calculation"
                      >
                        <option value="full_amount">Full item amount</option>
                        <option value="percentage">Percentage</option>
                      </select>
                      {affiliateDraft.commissionType === "percentage" && (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-800 focus:border-[var(--accent)] dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                          value={affiliateDraft.commissionRate}
                          onChange={(event) => setAffiliateDraft((current) => ({
                            ...current,
                            commissionRate: event.target.value,
                          }))}
                          placeholder="Affiliate default rate"
                          aria-label="Item commission rate"
                        />
                      )}
                    </>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => saveAffiliate(item)}
                      disabled={savingItemId === item.id}
                      className="rounded-md bg-[var(--accent)] px-2 py-1 text-[10px] font-bold text-white disabled:opacity-50"
                    >
                      {savingItemId === item.id ? "Saving..." : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingItemId(null)}
                      disabled={savingItemId === item.id}
                      className="rounded-md px-2 py-1 text-[10px] font-bold text-gray-500 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="min-w-32">
                  <p className="font-semibold text-gray-800 dark:text-gray-100">
                    {item.affiliate_name || "Unassigned"}
                  </p>
                  {item.affiliate_name && (
                    <p className="mt-0.5 text-[10px] text-gray-500 dark:text-gray-400">
                      {item.affiliate_commission_type === "percentage"
                        ? `${item.affiliate_commission_rate}% commission`
                        : "Full item amount"}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => beginAffiliateEdit(item)}
                    className="mt-1 text-[10px] font-bold text-[var(--accent)] hover:underline"
                  >
                    {item.affiliate_name ? "Edit affiliate" : "Assign affiliate"}
                  </button>
                </div>
              )}
            </td>

            <td className="p-2 text-right font-bold text-[var(--accent)]">
              {item.affiliate_name ? `₱${item.affiliate_commission_amount}` : "—"}
            </td>

            <td className="p-2 text-right">
              {isDraft && (
                <button
                  onClick={() => handleDelete(item.id)}
                  className="font-semibold text-red-600 hover:underline dark:text-red-400"
                >
                  Remove
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
