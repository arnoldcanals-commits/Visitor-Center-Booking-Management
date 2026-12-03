import React, { useMemo, useState } from "react";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { CalendarDays, Package, Save, UserRound, X } from "lucide-react";

const fieldClass =
  "mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const labelClass =
  "block text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400";

export default function BookingModal({
  isOpen,
  close,
  form,
  setForm,
  handleSave,
  editing,
  users = [],
  packages = [],
  activities = [],
  events = [],
  statusChoices = [],
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const availableEvents = useMemo(
    () => events.filter((event) =>
      String(event.package) === String(form.package) &&
      !event.is_archived &&
      event.is_active !== false
    ),
    [events, form.package]
  );
  const availableActivities = useMemo(
    () => activities.filter((activity) =>
      String(activity.package) === String(form.package) &&
      activity.is_active !== false
    ),
    [activities, form.package]
  );
  const selectedTourist = users.find(
    (user) => String(user.id) === String(form.tourist)
  );

  const setField = (field, value) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.tourist || !form.package || !form.check_in) {
      setError("Choose a visitor and package, and enter a check-in time.");
      return;
    }
    if (form.check_out && new Date(form.check_out) <= new Date(form.check_in)) {
      setError("Check-out must be later than check-in.");
      return;
    }

    const payload = {
      tourist: Number(form.tourist),
      package: Number(form.package),
      event: form.event ? Number(form.event) : null,
      check_in: form.check_in,
      check_out: form.check_out || null,
      status: form.status || "pending",
      selected_activities: (form.selected_activities || []).map(Number),
    };

    setSaving(true);
    try {
      const saved = await handleSave(payload);
      if (saved) close();
      else setError("Could not save this booking. Check the fields and try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <Motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/60 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) close();
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="presentation"
        >
          <Motion.form
            onSubmit={submit}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
            initial={{ y: 18, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 18, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-modal-title"
          >
            <header className="flex items-start justify-between gap-4 border-b border-gray-100 bg-gray-50/80 px-5 py-5 dark:border-gray-700 dark:bg-gray-800 sm:px-7">
              <div>
                <p className="mb-1 text-[10px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">
                  Booking management
                </p>
                <h2 id="booking-modal-title" className="text-xl font-black text-gray-900 dark:text-gray-50">
                  {editing ? "Edit booking" : "Create booking"}
                </h2>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Set the visitor, tour, schedule, and selected activities.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                disabled={saving}
                aria-label="Close booking dialog"
                className="rounded-xl p-2 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </header>

            <div className="space-y-5 overflow-y-auto px-5 py-6 sm:px-7">
              {error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {editing ? (
                  <>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2"><UserRound size={13} /> Visitor</span>
                      <input
                        className={fieldClass}
                        value={selectedTourist?.username || "Current visitor"}
                        readOnly
                      />
                    </label>
                    <label className={labelClass}>
                      Email
                      <input
                        className={fieldClass}
                        type="email"
                        value={selectedTourist?.email || ""}
                        readOnly
                        placeholder="Email unavailable"
                      />
                    </label>
                  </>
                ) : (
                  <label className={labelClass}>
                    <span className="flex items-center gap-2"><UserRound size={13} /> Visitor</span>
                    <select
                      className={fieldClass}
                      value={form.tourist || ""}
                      onChange={(event) => setField("tourist", event.target.value)}
                      required
                    >
                      <option value="">Select a visitor</option>
                      {users.filter((user) => user.role === "tourist").map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.username}{user.email ? ` · ${user.email}` : ""}
                        </option>
                      ))}
                      {form.tourist && !users.some((user) => String(user.id) === String(form.tourist)) && (
                        <option value={form.tourist}>Current visitor</option>
                      )}
                    </select>
                  </label>
                )}

                <label className={labelClass}>
                  <span className="flex items-center gap-2"><Package size={13} /> Tour package</span>
                  <select
                    className={fieldClass}
                    value={form.package || ""}
                    onChange={(event) => setForm((current) => ({
                      ...current,
                      package: event.target.value,
                      event: "",
                      selected_activities: [],
                    }))}
                    required
                  >
                    <option value="">Select a package</option>
                    {packages.filter((item) => !item.is_archived).map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </select>
                </label>

                <label className={labelClass}>
                  Event
                  <select
                    className={fieldClass}
                    value={form.event || ""}
                    onChange={(event) => setField("event", event.target.value)}
                    disabled={!form.package}
                  >
                    <option value="">No event assigned</option>
                    {availableEvents.map((event) => (
                      <option key={event.id} value={event.id}>
                        {event.package_name} · {event.start_date} to {event.end_date}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={labelClass}>
                  Booking status
                  <select
                    className={fieldClass}
                    value={form.status || "pending"}
                    onChange={(event) => setField("status", event.target.value)}
                  >
                    {statusChoices.map((choice) => (
                      <option key={choice.value} value={choice.value}>{choice.label}</option>
                    ))}
                  </select>
                </label>

                <label className={labelClass}>
                  <span className="flex items-center gap-2"><CalendarDays size={13} /> Check-in</span>
                  <input
                    type="datetime-local"
                    className={fieldClass}
                    value={form.check_in || ""}
                    onChange={(event) => setField("check_in", event.target.value)}
                    required
                  />
                </label>

                <label className={labelClass}>
                  <span className="flex items-center gap-2"><CalendarDays size={13} /> Check-out</span>
                  <input
                    type="datetime-local"
                    className={fieldClass}
                    value={form.check_out || ""}
                    min={form.check_in || undefined}
                    onChange={(event) => setField("check_out", event.target.value)}
                  />
                </label>
              </div>

              {form.package && (
                <label className={labelClass}>
                  Selected activities
                  <select
                    multiple
                    className={`${fieldClass} min-h-32`}
                    value={(form.selected_activities || []).map(String)}
                    onChange={(event) => setField(
                      "selected_activities",
                      Array.from(event.target.selectedOptions, (option) => option.value)
                    )}
                  >
                    {availableActivities.map((activity) => (
                      <option key={activity.id} value={activity.id}>
                        {activity.name}{Number(activity.extra_price) > 0 ? ` · +${Number(activity.extra_price).toFixed(2)}` : ""}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-gray-400 dark:text-gray-500">
                    Hold Ctrl (Windows) or Command (Mac) to select multiple.
                  </span>
                </label>
              )}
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
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-black text-white shadow-sm transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
              >
                <Save size={15} />
                {saving ? "Saving…" : editing ? "Save changes" : "Create booking"}
              </button>
            </footer>
          </Motion.form>
        </Motion.div>
      )}
    </AnimatePresence>
  );
}
