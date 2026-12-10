import { useEffect, useState } from "react";
import api from "../api";
import { Plus, Trash2, Pencil, Archive, ArchiveRestore, X } from "lucide-react";

const emptyForm = {
  name: "",
  description: "",
  default_amount: "",
  default_affiliate: "",
  default_commission_rate: "",
  is_active: true,
};

export default function FeesManager() {
  const [fees, setFees] = useState([]);
  const [affiliates, setAffiliates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  // -------------------------
  // Fetch Fee Types
  // -------------------------
  const fetchFees = async () => {
    setLoading(true);
    try {
      const [feeResponse, affiliateResponse] = await Promise.all([
        api.get("api/site_admin/fee-types/"),
        api.get("api/site_admin/affiliates/"),
      ]);
      setFees(feeResponse.data);
      setAffiliates(affiliateResponse.data);
    } catch (err) {
      console.error("Failed to fetch fees:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFees();
  }, []);

  const visibleFees = fees.filter((fee) =>
    showArchived ? fee.is_archived : !fee.is_archived
  );

  // -------------------------
  // Handle Input
  // -------------------------
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setForm({
      ...form,
      [name]: type === "checkbox" ? checked : value,
    });
  };

  // -------------------------
  // Modal open/close helpers
  // -------------------------
  const openCreateModal = () => {
    setForm(emptyForm);
    setEditingId(null);
    setSaveError("");
    setIsModalOpen(true);
  };

  const openEditModal = (fee) => {
    const affiliateId = fee.default_affiliate == null
      ? ""
      : String(fee.default_affiliate);
    const affiliate = affiliates.find((item) => String(item.id) === affiliateId);
    setForm({
      name: fee.name,
      description: fee.description || "",
      default_amount: fee.default_amount,
      default_affiliate: affiliateId,
      default_commission_rate: affiliate?.default_commission_rate ?? "",
      is_active: fee.is_active,
    });
    setEditingId(fee.id);
    setSaveError("");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setSaveError("");
  };

  // -------------------------
  // Create / Update
  // -------------------------
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveError("");
    let saved = false;
    let feeSaved = false;

    try {
      const payload = {
        ...form,
        default_affiliate: form.default_affiliate || null,
      };
      delete payload.default_commission_rate;
      let feeResponse;
      if (editingId) {
        feeResponse = await api.put(`api/site_admin/fee-types/${editingId}/`, payload);
      } else {
        feeResponse = await api.post("api/site_admin/fee-types/", payload);
        setEditingId(feeResponse.data.id);
      }
      feeSaved = true;

      if (form.default_affiliate) {
        await api.patch(`api/site_admin/affiliates/${form.default_affiliate}/`, {
          default_commission_rate: form.default_commission_rate === ""
            ? null
            : form.default_commission_rate,
        });
      }

      closeModal();
      saved = true;
    } catch (err) {
      console.error("Save failed:", err);
      const data = err.response?.data;
      const details = data && typeof data === "object"
        ? Object.entries(data)
          .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(" ") : value}`)
          .join(" | ")
        : "";
      setSaveError(feeSaved
        ? `Fee saved, but the affiliate commission could not be updated. ${details}`
        : details || "Could not save this fee and affiliate commission.");
    } finally {
      setSaving(false);
    }

    if (saved) await fetchFees();
  };

  // -------------------------
  // Delete
  // -------------------------
  const handleDelete = async (id) => {
    if (!confirm("Delete this fee?")) return;

    try {
      await api.delete(`api/site_admin/fee-types/${id}/`);
      fetchFees();
    } catch (err) {
      console.error("Delete failed:", err);
    }
  };

  // -------------------------
  // Archive / Restore
  // -------------------------
  const handleArchiveToggle = async (fee) => {
    try {
      await api.patch(`api/site_admin/fee-types/${fee.id}/`, { is_archived: !fee.is_archived });
      fetchFees();
    } catch (err) {
      console.error("Archive toggle failed:", err);
    }
  };

  // -------------------------
  // UI
  // -------------------------
  return (
    <div className="mt-4">
      {/* HEADER ROW */}
      <div className="flex items-center justify-between bg-white dark:bg-gray-800 dark:text-gray-50 dark:border-gray-900 border rounded-xl px-4 py-3 shadow-sm mb-4">
        <h2 className="font-bold text-lg">
          {showArchived ? "Viewing Archive" : "Fee Types"}
        </h2>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowArchived((prev) => !prev)}
            className="px-3 py-2 rounded-lg border text-sm font-medium dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
          >
            {showArchived ? "Viewing Archive" : "View Archive"}
          </button>

          {!showArchived && (
            <button
              onClick={openCreateModal}
              className="bg-[var(--accent)] text-white px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2 hover:opacity-90 transition"
            >
              <Plus size={16} />
              Add Fee
            </button>
          )}
        </div>
      </div>

      {/* LIST */}
      <div className="bg-white p-4 rounded-xl border shadow-sm dark:bg-gray-800 dark:text-gray-50 dark:border-gray-900">
        {loading ? (
          <p className="text-gray-400">Loading...</p>
        ) : (
          <div className="space-y-3">
            {visibleFees.map((fee) => (
              <div
                key={fee.id}
                className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-900 dark:border-gray-700"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{fee.name}</p>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        fee.is_active
                          ? "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-400"
                          : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                      }`}
                    >
                      {fee.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--accent)]">
                    ₱{fee.default_amount}
                  </p>
                  {fee.default_affiliate && (
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Default affiliate:{" "}
                      {affiliates.find(
                        (affiliate) => affiliate.id === fee.default_affiliate
                      )?.name || "Affiliate"}
                      {(() => {
                        const affiliate = affiliates.find(
                          (item) => item.id === fee.default_affiliate
                        );
                        return affiliate?.default_commission_rate == null
                          ? " · no default rate"
                          : ` · ${affiliate.default_commission_rate}% commission`;
                      })()}
                    </p>
                  )}
                </div>

                <div className="flex gap-2">
                  {!showArchived && (
                    <button
                      onClick={() => openEditModal(fee)}
                      className="p-2 hover:bg-blue-50 dark:hover:bg-blue-500 rounded"
                      title="Edit"
                    >
                      <Pencil size={16} />
                    </button>
                  )}

                  <button
                    onClick={() => handleArchiveToggle(fee)}
                    className="p-2 hover:bg-yellow-50 dark:hover:bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 rounded"
                    title={fee.is_archived ? "Restore" : "Archive"}
                  >
                    {fee.is_archived ? (
                      <ArchiveRestore size={16} />
                    ) : (
                      <Archive size={16} />
                    )}
                  </button>

                  <button
                    onClick={() => handleDelete(fee.id)}
                    className="p-2 hover:bg-red-50 dark:hover:bg-white text-red-500 rounded"
                    title="Delete"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}

            {visibleFees.length === 0 && (
              <p className="text-gray-400">
                {showArchived ? "No archived fees." : "No fees created yet."}
              </p>
            )}
          </div>
        )}
      </div>

      {/* EDIT / CREATE MODAL */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={closeModal}
        >
          <div
            className="bg-white dark:bg-gray-800 dark:text-gray-50 dark:border-gray-900 border rounded-xl shadow-xl w-full max-w-md p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">
                {editingId ? "Edit Fee" : "Create Fee"}
              </h2>
              <button
                onClick={closeModal}
                className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <input
                name="name"
                placeholder="Fee Name"
                value={form.name}
                onChange={handleChange}
                className="w-full border p-2 rounded dark:bg-gray-700 dark:text-gray-50 dark:border-gray-600"
                required
              />

              <textarea
                name="description"
                placeholder="Description"
                value={form.description}
                onChange={handleChange}
                className="w-full border p-2 rounded dark:bg-gray-700 dark:text-gray-50 dark:border-gray-600"
              />

              <input
                name="default_amount"
                type="number"
                placeholder="Default Amount"
                value={form.default_amount}
                onChange={handleChange}
                className="w-full border p-2 rounded dark:bg-gray-700 dark:text-gray-50 dark:border-gray-600"
                required
              />

              <label className="block text-sm font-medium">
                Default Affiliate
              </label>
              <select
                name="default_affiliate"
                value={form.default_affiliate}
                onChange={(event) => {
                  const affiliateId = event.target.value;
                  const affiliate = affiliates.find(
                    (item) => String(item.id) === affiliateId
                  );
                  setForm((current) => ({
                    ...current,
                    default_affiliate: affiliateId,
                    default_commission_rate: affiliate?.default_commission_rate ?? "",
                  }));
                }}
                className="w-full border p-2 rounded dark:bg-gray-700 dark:text-gray-50 dark:border-gray-600"
              >
                <option value="">No default affiliate</option>
                {affiliates
                  .filter((affiliate) =>
                    (affiliate.is_active && !affiliate.is_archived) ||
                    String(affiliate.id) === form.default_affiliate
                  )
                  .map((affiliate) => (
                    <option key={affiliate.id} value={String(affiliate.id)}>
                      {affiliate.name}{!affiliate.is_active ? " (inactive)" : ""}
                    </option>
                  ))}
              </select>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                New bill items using this fee will start with this affiliate. You can change it on the bill.
              </p>

              {form.default_affiliate && (
                <>
                  <label className="block text-sm font-medium">
                    Default affiliate commission (%)
                    <input
                      name="default_commission_rate"
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={form.default_commission_rate}
                      onChange={handleChange}
                      className="mt-1 w-full border p-2 rounded dark:bg-gray-700 dark:text-gray-50 dark:border-gray-600"
                    />
                  </label>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    This updates the affiliate&apos;s default rate for future percentage-based commissions. Existing bill items keep their saved rates.
                  </p>
                </>
              )}

              {saveError && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {saveError}
                </p>
              )}

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="is_active"
                  checked={form.is_active}
                  onChange={handleChange}
                  className="bg-[var(--accent)]"
                />
                Active
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full border py-2 rounded dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-[var(--accent)] text-white py-2 rounded flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Plus size={16} />
                  {saving ? "Saving..." : editingId ? "Update Fee" : "Add Fee"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}