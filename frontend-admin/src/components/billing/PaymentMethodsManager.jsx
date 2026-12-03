import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import api from "../../api";

const emptyForm = { name: "", isActive: true };

function getErrorMessage(error) {
  const data = error.response?.data;
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    return Object.entries(data)
      .map(([field, messages]) => {
        const message = Array.isArray(messages) ? messages.join(" ") : String(messages);
        return field === "non_field_errors" || field === "detail"
          ? message
          : `${field}: ${message}`;
      })
      .join(" ");
  }
  return "The request could not be completed. Please try again.";
}

export default function PaymentMethodsManager() {
  const [methods, setMethods] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [qrFile, setQrFile] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const loadMethods = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("api/site_admin/payment-methods/");
      setMethods(Array.isArray(response.data) ? response.data : []);
      setError("");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMethods();
  }, [loadMethods]);

  const closeModal = () => {
    setIsModalOpen(false);
    setForm(emptyForm);
    setQrFile(null);
    setEditingId(null);
  };

  const openCreateModal = () => {
    setForm(emptyForm);
    setQrFile(null);
    setEditingId(null);
    setError("");
    setIsModalOpen(true);
  };

  const openEditModal = (method) => {
    if (method.name.trim().toLowerCase() === "walk-in" || method.is_archived) return;
    setForm({ name: method.name, isActive: method.is_active });
    setQrFile(null);
    setEditingId(method.id);
    setError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSaving(true);

    const data = new FormData();
    data.append("name", form.name.trim());
    data.append("is_active", String(form.isActive));
    if (qrFile) data.append("qr_code", qrFile);

    try {
      if (editingId) {
        await api.patch(`api/site_admin/payment-methods/${editingId}/`, data);
      } else {
        await api.post("api/site_admin/payment-methods/", data);
      }
      closeModal();
      await loadMethods();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const updateMethod = async (method, payload) => {
    setError("");
    setUpdatingId(method.id);
    try {
      await api.patch(`api/site_admin/payment-methods/${method.id}/`, payload);
      await loadMethods();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleArchiveToggle = (method) => {
    const archiving = !method.is_archived;
    updateMethod(method, {
      is_archived: archiving,
      ...(archiving ? { is_active: false } : {}),
    });
  };

  const handleDelete = async (method) => {
    if (method.name.trim().toLowerCase() === "walk-in") return;
    if (!window.confirm(`Delete the ${method.name} payment method?`)) return;
    setError("");
    setUpdatingId(method.id);
    try {
      await api.delete(`api/site_admin/payment-methods/${method.id}/`);
      await loadMethods();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setUpdatingId(null);
    }
  };

  const searchTerm = search.trim().toLowerCase();
  const visibleMethods = methods.filter((method) => {
    const matchesArchive = Boolean(method.is_archived) === showArchived;
    const matchesSearch = method.name.toLowerCase().includes(searchTerm);
    return matchesArchive && matchesSearch;
  });
  const archivedCount = methods.filter((method) => method.is_archived).length;
  const activeCount = methods.filter(
    (method) => method.is_active && !method.is_archived,
  ).length;

  return (
    <section className="space-y-5">
      <header className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100">
            {showArchived ? "Archived payment methods" : "Payment methods"}
          </h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
            Manage customer availability, uploaded QR codes, and archived methods.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived((current) => !current)}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            {showArchived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
            {showArchived ? "View current" : `View archive (${archivedCount})`}
          </button>
          {!showArchived && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              <Plus size={16} />
              Add payment method
            </button>
          )}
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-md">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search payment methods..."
            aria-label="Search payment methods"
            className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-10 pr-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          />
        </label>
        {!showArchived && (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {activeCount} active · {methods.length - activeCount - archivedCount} inactive
          </p>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        {loading ? (
          <p className="p-5 text-sm text-gray-500 dark:text-gray-400">
            Loading payment methods...
          </p>
        ) : visibleMethods.length === 0 ? (
          <p className="p-5 text-sm text-gray-500 dark:text-gray-400">
            {showArchived
              ? "No archived payment methods found."
              : searchTerm
                ? "No payment methods match your search."
                : "No payment methods have been added."}
          </p>
        ) : (
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {visibleMethods.map((method) => {
              const isWalkIn = method.name.trim().toLowerCase() === "walk-in";
              const isBusy = updatingId === method.id;

              return (
                <li
                  key={method.id}
                  className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center"
                >
                  {method.qr_code ? (
                    <img
                      src={method.qr_code}
                      alt={`${method.name} QR code`}
                      className="h-16 w-16 shrink-0 rounded border border-gray-200 object-contain dark:border-gray-600"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded border border-gray-200 text-xs text-gray-500 dark:border-gray-600 dark:text-gray-400">
                      No QR
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium text-gray-900 dark:text-gray-100">
                        {method.name}
                      </p>
                      {isWalkIn && (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                          Default
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          method.is_archived
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                            : method.is_active
                              ? "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300"
                              : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                        }`}
                      >
                        {method.is_archived
                          ? "Archived"
                          : method.is_active
                            ? "Active"
                            : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {isWalkIn
                        ? "Available to customers controls whether Walk-in appears during booking."
                        : method.is_active && !method.is_archived
                          ? "Available to customers"
                          : "Not shown during booking"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!showArchived && !isWalkIn && (
                      <button
                        type="button"
                        onClick={() => openEditModal(method)}
                        disabled={isBusy}
                        className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Pencil size={15} />
                          Edit
                        </span>
                      </button>
                    )}

                    {!showArchived && (
                      <button
                        type="button"
                        onClick={() =>
                          updateMethod(method, { is_active: !method.is_active })
                        }
                        disabled={isBusy}
                        className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                      >
                        {method.is_active ? "Deactivate" : "Activate"}
                      </button>
                    )}

                    {showArchived ? (
                      <button
                        type="button"
                        onClick={() => handleArchiveToggle(method)}
                        disabled={isBusy}
                        title="Restore payment method"
                        aria-label={`Restore ${method.name}`}
                        className="rounded-lg p-2 text-amber-700 hover:bg-amber-50 disabled:opacity-50 dark:text-amber-300 dark:hover:bg-amber-500/10"
                      >
                        <ArchiveRestore size={18} />
                      </button>
                    ) : !isWalkIn ? (
                      <button
                        type="button"
                        onClick={() => handleArchiveToggle(method)}
                        disabled={isBusy}
                        title="Archive payment method"
                        aria-label={`Archive ${method.name}`}
                        className="rounded-lg p-2 text-amber-700 hover:bg-amber-50 disabled:opacity-50 dark:text-amber-300 dark:hover:bg-amber-500/10"
                      >
                        <Archive size={18} />
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => handleDelete(method)}
                      disabled={isBusy || isWalkIn}
                      title={
                        isWalkIn
                          ? "The default payment method cannot be deleted"
                          : "Delete payment method"
                      }
                      aria-label={
                        isWalkIn
                          ? "Walk-in is the default and cannot be deleted"
                          : `Delete ${method.name}`
                      }
                      className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-red-950/30"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-method-modal-title"
            className="w-full max-w-lg rounded-xl border border-gray-200 bg-white p-5 shadow-xl dark:border-gray-700 dark:bg-gray-800"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h3
                id="payment-method-modal-title"
                className="text-lg font-semibold text-gray-900 dark:text-gray-100"
              >
                {editingId ? "Edit payment method" : "Create payment method"}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="rounded p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
                Name
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, name: event.target.value }))
                  }
                  required
                  maxLength={100}
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                />
              </label>

              <label className="block text-sm font-medium text-gray-700 dark:text-gray-200">
                QR code image {editingId ? "(optional replacement)" : "(not required for Walk-in)"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required={!editingId && form.name.trim().toLowerCase() !== "walk-in"}
                  onChange={(event) =>
                    setQrFile(event.target.files?.[0] || null)
                  }
                  className="mt-1 block w-full text-sm text-gray-700 file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-2 dark:text-gray-200 dark:file:bg-gray-700"
                />
              </label>

              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      isActive: event.target.checked,
                    }))
                  }
                  className="rounded border-gray-300"
                />
                Available to customers
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full rounded-lg border border-gray-300 py-2 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {editingId ? <Pencil size={16} /> : <Plus size={16} />}
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Save changes"
                      : "Add method"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
