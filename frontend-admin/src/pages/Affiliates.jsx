import { useContext, useState } from "react";
import { Pencil, Plus, Users, X } from "lucide-react";
import AccentBadge from "../components/AccentBadge";
import { AdminDataContext } from "../contexts/AdminDataContext";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  notes: "",
  default_commission_rate: "",
  is_active: true,
};

const inputClass =
  "mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const labelClass =
  "block text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400";

export default function Affiliates() {
  const { adminData, createItem, updateItem } = useContext(AdminDataContext);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const affiliates = adminData.affiliates || [];

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError("");
  };

  const editAffiliate = (affiliate) => {
    setEditingId(affiliate.id);
    setForm({
      name: affiliate.name || "",
      email: affiliate.email || "",
      phone: affiliate.phone || "",
      notes: affiliate.notes || "",
      default_commission_rate: affiliate.default_commission_rate ?? "",
      is_active: affiliate.is_active !== false,
    });
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const rate = form.default_commission_rate === ""
      ? null
      : Number(form.default_commission_rate);
    if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 100)) {
      setError("Default commission must be between 0 and 100 percent.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        default_commission_rate: rate,
      };
      const saved = editingId
        ? await updateItem("affiliates", editingId, payload)
        : await createItem("affiliates", payload);
      if (saved) resetForm();
      else setError("Could not save this affiliate. Please check the details and try again.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (affiliate) => {
    setError("");
    const saved = await updateItem("affiliates", affiliate.id, {
      is_active: !affiliate.is_active,
    });
    if (!saved) setError(`Could not update ${affiliate.name}. Please try again.`);
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm dark:bg-gray-800">
        <AccentBadge icon={Users}>Affiliate Management</AccentBadge>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Affiliate earnings come from bill items assigned to them.
        </p>
      </header>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <form
          onSubmit={handleSubmit}
          className="h-fit space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black text-gray-900 dark:text-gray-50">
              {editingId ? "Edit affiliate" : "Add affiliate"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
                aria-label="Cancel editing"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}

          <label className={labelClass}>
            Affiliate name
            <input
              className={inputClass}
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              maxLength={150}
              required
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Email <span className="normal-case tracking-normal">(optional)</span>
              <input
                type="email"
                className={inputClass}
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </label>
            <label className={labelClass}>
              Phone <span className="normal-case tracking-normal">(optional)</span>
              <input
                className={inputClass}
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                maxLength={40}
              />
            </label>
          </div>

          <label className={labelClass}>
            Default commission rate <span className="normal-case tracking-normal">(optional)</span>
            <div className="relative">
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                className={`${inputClass} pr-10`}
                value={form.default_commission_rate}
                onChange={(event) => setForm({ ...form, default_commission_rate: event.target.value })}
                placeholder="No default rate"
              />
              <span className="absolute right-3 top-1/2 mt-1 -translate-y-1/2 text-sm text-gray-400">%</span>
            </div>
            <span className="mt-1 block text-xs font-normal normal-case tracking-normal text-gray-500 dark:text-gray-400">
              Used for percentage-based items; each item's rate can be overridden.
            </span>
          </label>

          <label className={labelClass}>
            Notes <span className="normal-case tracking-normal">(optional)</span>
            <textarea
              className={inputClass}
              rows={3}
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </label>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-200">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
              className="accent-[var(--accent)]"
            />
            Active and available for bill items
          </label>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-black text-white transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
          >
            <Plus size={16} />
            {saving ? "Saving..." : editingId ? "Save changes" : "Add affiliate"}
          </button>
        </form>

        <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
            <h2 className="font-black text-gray-900 dark:text-gray-50">Affiliates</h2>
            <span className="rounded-full bg-[var(--accent)]/10 px-3 py-1 text-xs font-bold text-[var(--accent)]">
              {affiliates.length}
            </span>
          </div>

          {affiliates.length === 0 ? (
            <p className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
              No affiliates yet. Add one to assign it to bill items.
            </p>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {affiliates.map((affiliate) => (
                <article key={affiliate.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <h3 className="truncate font-bold text-gray-900 dark:text-gray-50">{affiliate.name}</h3>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {[affiliate.email, affiliate.phone].filter(Boolean).join(" · ") || "No contact details"}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Default rate: {affiliate.default_commission_rate == null
                        ? "Not set"
                        : `${affiliate.default_commission_rate}%`}
                      {affiliate.notes ? ` · ${affiliate.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${
                      affiliate.is_active
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                    }`}>
                      {affiliate.is_active ? "Active" : "Inactive"}
                    </span>
                    <button
                      type="button"
                      onClick={() => editAffiliate(affiliate)}
                      className="rounded-lg p-2 text-[var(--accent)] transition hover:bg-[var(--accent)]/10"
                      aria-label={`Edit ${affiliate.name}`}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(affiliate)}
                      className="text-xs font-bold text-gray-500 hover:text-[var(--accent)] dark:text-gray-400"
                    >
                      {affiliate.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
