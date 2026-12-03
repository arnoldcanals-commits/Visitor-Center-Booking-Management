import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion as Motion } from "framer-motion";
import {
  ChevronDown,
  FileText,
  MapPin,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";

const fieldClass =
  "mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const labelClass =
  "block text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400";
const GENDER_OPTIONS = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "other", label: "Other" },
];

const GuestCard = ({ guest, index, onChange, onRemove, disabled }) => {
  const [expanded, setExpanded] = useState(!guest.id);
  const previewUrl = useMemo(
    () => guest.uploaded_image ? URL.createObjectURL(guest.uploaded_image) : null,
    [guest.uploaded_image]
  );
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const documentUrl = previewUrl || (!guest.remove_document && guest.id_document_url);
  const isImage = guest.uploaded_image
    ? guest.uploaded_image.type.startsWith("image/")
    : /\.(png|jpe?g|gif|webp|bmp)(\?.*)?$/i.test(guest.id_document_url || "");

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-gray-50 dark:hover:bg-gray-700/60"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/10 text-[var(--accent)]">
            <Users size={17} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-gray-900 dark:text-gray-100">
              {guest.full_name?.trim() || `New guest ${index + 1}`}
            </span>
            <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wider text-gray-400">
              {guest.local ? "Local resident" : "International visitor"}
              {guest.gender ? ` · ${guest.gender}` : ""}
            </span>
          </span>
        </span>
        <ChevronDown className={`shrink-0 text-gray-400 transition-transform ${expanded ? "rotate-180" : ""}`} size={18} />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <Motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="space-y-4 border-t border-gray-100 p-4 dark:border-gray-700">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={`${labelClass} sm:col-span-2`}>
                  Full name
                  <input
                    className={fieldClass}
                    autoComplete="name"
                    maxLength={100}
                    value={guest.full_name || ""}
                    onChange={(event) => onChange(index, { full_name: event.target.value })}
                    aria-required="true"
                    disabled={disabled}
                  />
                </label>

                <label className={labelClass}>
                  Age
                  <input
                    type="number"
                    min="0"
                    max="130"
                    step="1"
                    className={fieldClass}
                    value={guest.age ?? ""}
                    onChange={(event) => onChange(index, { age: event.target.value })}
                    aria-required="true"
                    disabled={disabled}
                  />
                </label>

                <label className={labelClass}>
                  Gender
                  <select
                    className={fieldClass}
                    value={guest.gender || ""}
                    onChange={(event) => onChange(index, { gender: event.target.value })}
                    aria-required="true"
                    disabled={disabled}
                  >
                    <option value="">Select gender</option>
                    {guest.gender && !GENDER_OPTIONS.some((option) => option.value === guest.gender) && (
                      <option value={guest.gender}>{guest.gender}</option>
                    )}
                    {GENDER_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>

                <label className={`${labelClass} sm:col-span-2`}>
                  ID / passport number
                  <input
                    className={fieldClass}
                    maxLength={50}
                    value={guest.id_number || ""}
                    onChange={(event) => onChange(index, { id_number: event.target.value })}
                    disabled={disabled}
                  />
                </label>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-gray-900">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
                  checked={Boolean(guest.local)}
                  onChange={(event) => onChange(index, { local: event.target.checked })}
                  disabled={disabled}
                />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-gray-800 dark:text-gray-100">
                    <MapPin size={14} className="text-[var(--accent)]" /> Local resident
                  </span>
                  <span className="mt-0.5 block text-[11px] font-normal text-gray-500 dark:text-gray-400">
                    Mark this visitor as a local resident.
                  </span>
                </span>
              </label>

              <div className="space-y-2">
                <span className={labelClass}>ID document</span>
                {documentUrl && (
                  isImage ? (
                    <img
                      src={documentUrl}
                      alt={`ID document for ${guest.full_name || "guest"}`}
                      className="max-h-52 w-full rounded-xl border border-gray-200 object-contain dark:border-gray-700"
                    />
                  ) : (
                    <a
                      href={documentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-gray-200 p-3 text-xs font-bold text-[var(--accent)] dark:border-gray-700"
                    >
                      <FileText size={16} /> View current document
                    </a>
                  )
                )}
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 px-4 py-3 text-xs font-bold text-gray-600 transition hover:border-[var(--accent)] hover:bg-[var(--accent)]/5 dark:border-gray-600 dark:text-gray-300">
                  <Upload size={15} className="text-[var(--accent)]" />
                  {guest.uploaded_image ? guest.uploaded_image.name : "Choose image or PDF"}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="sr-only"
                    onChange={(event) => onChange(index, {
                      uploaded_image: event.target.files?.[0] || null,
                      remove_document: false,
                    })}
                    disabled={disabled}
                  />
                </label>
                {documentUrl && (
                  <button
                    type="button"
                    onClick={() => onChange(index, { uploaded_image: null, remove_document: true })}
                    disabled={disabled}
                    className="text-xs font-bold text-red-600 hover:text-red-700 disabled:opacity-50 dark:text-red-400"
                  >
                    Remove document
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => onRemove(index)}
                disabled={disabled}
                className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 size={14} /> Remove from this booking
              </button>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

const blankGuest = () => ({
  full_name: "",
  age: "",
  gender: "",
  id_number: "",
  local: false,
  id_document_url: null,
  uploaded_image: null,
  remove_document: false,
});

export default function GuestModal({ guestModal, setGuestModal, saveGuests }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!guestModal.open) return null;

  const close = () => {
    if (!saving) {
      setError("");
      setGuestModal({ open: false, guests: [], bookingId: null });
    }
  };

  const updateGuest = (index, changes) => {
    setGuestModal((current) => ({
      ...current,
      guests: current.guests.map((guest, guestIndex) =>
        guestIndex === index ? { ...guest, ...changes } : guest
      ),
    }));
  };

  const addGuest = () => {
    setGuestModal((current) => ({
      ...current,
      guests: [...current.guests, blankGuest()],
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError("");

    const invalidGuest = guestModal.guests.find((guest) =>
      !guest.full_name?.trim() ||
      guest.age === "" ||
      !Number.isInteger(Number(guest.age)) ||
      Number(guest.age) < 0 ||
      !guest.gender
    );
    if (invalidGuest) {
      setError("Each guest needs a name, a valid age, and a gender.");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveGuests(guestModal.bookingId, guestModal.guests);
      if (saved) {
        setGuestModal({ open: false, guests: [], bookingId: null });
      } else {
        setError("Could not save guest changes. Check the fields and try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <Motion.div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/60 p-3 backdrop-blur-sm sm:p-6"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) close();
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        role="presentation"
      >
        <Motion.form
          onSubmit={handleSave}
          className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
          initial={{ y: 18, opacity: 0, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 18, opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="guest-modal-title"
        >
          <header className="flex items-start justify-between gap-4 border-b border-gray-100 bg-gray-50/80 px-5 py-5 dark:border-gray-700 dark:bg-gray-800 sm:px-7">
            <div>
              <p className="mb-1 text-[10px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">
                Booking · #{guestModal.bookingId}
              </p>
              <h2 id="guest-modal-title" className="text-xl font-black text-gray-900 dark:text-gray-50">
                Guests
              </h2>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Review guest details and documents for this booking.
              </p>
            </div>
            <button
              type="button"
              onClick={close}
              disabled={saving}
              aria-label="Close guest dialog"
              className="rounded-xl p-2 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
            >
              <X size={18} />
            </button>
          </header>

          <div className="space-y-4 overflow-y-auto px-5 py-5 sm:px-7">
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}
            {guestModal.guests.length === 0 && (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-5 py-8 text-center dark:border-gray-700 dark:bg-gray-800/60">
                <Users className="mx-auto mb-2 text-gray-400" size={22} />
                <p className="text-sm font-bold text-gray-700 dark:text-gray-200">No guests added</p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Add guests to keep the booking manifest complete.</p>
              </div>
            )}
            {guestModal.guests.map((guest, index) => (
              <GuestCard
                key={guest.id || `new-${index}`}
                guest={guest}
                index={index}
                onChange={updateGuest}
                onRemove={(removeIndex) => setGuestModal((current) => ({
                  ...current,
                  guests: current.guests.filter((_, guestIndex) => guestIndex !== removeIndex),
                }))}
                disabled={saving}
              />
            ))}
            <button
              type="button"
              onClick={addGuest}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--accent)]/40 bg-[var(--accent)]/5 py-3 text-sm font-bold text-[var(--accent)] transition hover:bg-[var(--accent)]/10 disabled:opacity-50"
            >
              <UserPlus size={17} /> Add guest
            </button>
          </div>

          <footer className="flex flex-col-reverse gap-3 border-t border-gray-100 bg-gray-50/80 px-5 py-4 dark:border-gray-700 dark:bg-gray-800 sm:flex-row sm:justify-end sm:px-7">
            <button
              type="button"
              onClick={close}
              disabled={saving}
              className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-bold text-gray-600 transition hover:bg-white disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-black text-white transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save guests"}
            </button>
          </footer>
        </Motion.form>
      </Motion.div>
    </AnimatePresence>
  );
}
