import React, { useEffect, useState } from "react";
import moment from "moment";
import { AnimatePresence, motion as Motion } from "framer-motion";
import { CalendarDays, Check, Plus, ShieldCheck, Users, X } from "lucide-react";

const fieldClass =
  "mt-1 w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100";
const labelClass =
  "block text-[10px] font-black uppercase tracking-widest text-gray-500 dark:text-gray-400";
const emptyEvent = {
  start_date: "",
  end_date: "",
  slot_limit: 10,
  is_group_event: true,
  requires_permit: false,
  required_qualification: "",
  required_permit_type: "",
  assigned_guide: "",
};

export default function EventAssignModal({
  eventModal,
  setEventModal,
  assignEvent,
  createItemWithResponse,
  qualifications = [],
  permitTypes = [],
  guides = [],
  allEvents = [],
}) {
  const { open, booking, validEvents } = eventModal;
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [newEvent, setNewEvent] = useState(emptyEvent);

  const close = () => {
    setEventModal({ open: false, booking: null, validEvents: [] });
    setCreating(false);
    setError("");
    setNewEvent(emptyEvent);
  };

  useEffect(() => {
    if (!open || !booking) return undefined;
    const handleEsc = (event) => {
      if (event.key === "Escape" && !saving) {
        setEventModal({ open: false, booking: null, validEvents: [] });
        setCreating(false);
        setError("");
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, booking, saving, setEventModal]);

  useEffect(() => {
    if (!open || !booking) return;
    setNewEvent({
      ...emptyEvent,
      start_date: booking.check_in ? moment(booking.check_in).format("YYYY-MM-DD") : "",
      end_date: booking.check_out
        ? moment(booking.check_out).format("YYYY-MM-DD")
        : booking.check_in
          ? moment(booking.check_in).format("YYYY-MM-DD")
          : "",
    });
  }, [open, booking]);

  const setField = (field, value) =>
    setNewEvent((current) => ({ ...current, [field]: value }));

  const guideHasDateConflict = (guideId) => allEvents.some((event) =>
    String(event.assigned_guide) === String(guideId) &&
    event.is_active !== false &&
    !event.is_archived &&
    moment(event.start_date).isSameOrBefore(newEvent.end_date) &&
    moment(event.end_date || event.start_date).isSameOrAfter(newEvent.start_date)
  );

  const handleAssign = async (event) => {
    setSaving(true);
    setError("");
    try {
      const assigned = await assignEvent(event);
      if (assigned) close();
      else setError("Could not assign this event. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (event) => {
    event.preventDefault();
    setError("");

    if (!booking?.package || !newEvent.start_date || !newEvent.end_date) {
      setError("The booking package and both event dates are required.");
      return;
    }
    if (newEvent.end_date < newEvent.start_date) {
      setError("The event end date must be on or after its start date.");
      return;
    }
    if (!Number.isInteger(Number(newEvent.slot_limit)) || Number(newEvent.slot_limit) < 1) {
      setError("The slot limit must be at least one.");
      return;
    }

    setSaving(true);
    try {
      const createdEvent = await createItemWithResponse("events", {
        ...newEvent,
        package: Number(booking.package),
        slot_limit: Number(newEvent.slot_limit),
        required_qualification: newEvent.required_qualification
          ? Number(newEvent.required_qualification)
          : null,
        required_permit_type: newEvent.required_permit_type
          ? Number(newEvent.required_permit_type)
          : null,
        assigned_guide: newEvent.assigned_guide
          ? Number(newEvent.assigned_guide)
          : null,
      });

      if (!createdEvent) {
        setError("Could not create the event. Check the event details and try again.");
        return;
      }
      const assigned = await assignEvent(createdEvent);
      if (assigned) close();
      else setError("The event was created, but could not be assigned to this booking.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && booking && (
        <Motion.div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-gray-950/60 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(event) => {
            if (!saving && event.target === event.currentTarget) close();
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="presentation"
        >
          <Motion.div
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
            initial={{ y: 18, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 18, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-assign-title"
          >
            <header className="flex items-start justify-between gap-4 border-b border-gray-100 bg-gray-50/80 px-5 py-5 dark:border-gray-700 dark:bg-gray-800 sm:px-7">
              <div>
                <p className="mb-1 text-[10px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">Booking · #{booking.id}</p>
                <h2 id="event-assign-title" className="text-xl font-black text-gray-900 dark:text-gray-50">
                  {creating ? "Create and assign event" : "Assign an event"}
                </h2>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {booking.package_name || "Tour package"} · {booking.tourist_name || "Visitor"}
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                disabled={saving}
                aria-label="Close event dialog"
                className="rounded-xl p-2 text-gray-500 transition hover:bg-gray-200 hover:text-gray-900 disabled:opacity-50 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </header>

            <div className="overflow-y-auto px-5 py-6 sm:px-7">
              {error && (
                <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </div>
              )}

              {!creating ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-xs font-black uppercase tracking-widest text-gray-500 dark:text-gray-400">
                      Matching events
                    </h3>
                    <span className="rounded-full bg-[var(--accent)]/10 px-2.5 py-1 text-[10px] font-bold text-[var(--accent)]">
                      {validEvents.length} available
                    </span>
                  </div>
                  {validEvents.length > 0 ? (
                    <ul className="space-y-3">
                      {validEvents.map((event) => (
                        <li key={event.id} className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="font-bold text-gray-900 dark:text-gray-100">{event.package_name}</p>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                              <CalendarDays size={13} />
                              {moment(event.start_date).format("MMM D, YYYY")} – {moment(event.end_date).format("MMM D, YYYY")}
                            </p>
                            <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">
                              {event.slots_available ?? "—"} seats available
                              {event.assigned_guide_name ? ` · Guide: ${event.assigned_guide_name}` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAssign(event)}
                            disabled={saving}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-xs font-black text-white transition hover:opacity-90 disabled:cursor-wait disabled:opacity-50"
                          >
                            <Check size={14} /> Assign event
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 px-5 py-8 text-center dark:border-gray-700 dark:bg-gray-800/60">
                      <CalendarDays className="mx-auto mb-2 text-gray-400" size={22} />
                      <p className="text-sm font-bold text-gray-700 dark:text-gray-200">No matching events</p>
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Create an event for this package and booking period.</p>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => { setError(""); setCreating(true); }}
                    className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-4 py-2.5 text-xs font-black text-[var(--accent)] transition hover:bg-[var(--accent)]/10"
                  >
                    <Plus size={15} /> Create a new event
                  </button>
                </div>
              ) : (
                <form id="create-booking-event" onSubmit={handleCreate} className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className={labelClass}>
                      <span className="flex items-center gap-2"><CalendarDays size={13} /> Start date</span>
                      <input
                        type="date"
                        required
                        className={fieldClass}
                        value={newEvent.start_date}
                        onChange={(event) => setField("start_date", event.target.value)}
                      />
                    </label>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2"><CalendarDays size={13} /> End date</span>
                      <input
                        type="date"
                        required
                        min={newEvent.start_date || undefined}
                        className={fieldClass}
                        value={newEvent.end_date}
                        onChange={(event) => setField("end_date", event.target.value)}
                      />
                    </label>
                    <label className={labelClass}>
                      <span className="flex items-center gap-2"><Users size={13} /> Slot limit</span>
                      <input
                        type="number"
                        min="1"
                        required
                        className={fieldClass}
                        value={newEvent.slot_limit}
                        onChange={(event) => setField("slot_limit", event.target.value)}
                      />
                    </label>
                    <label className={labelClass}>
                      Assigned guide
                      <select
                        className={fieldClass}
                        value={newEvent.assigned_guide}
                        onChange={(event) => setField("assigned_guide", event.target.value)}
                      >
                        <option value="">Unassigned</option>
                        {guides.map((guide) => {
                          const conflict = newEvent.start_date && newEvent.end_date &&
                            guideHasDateConflict(guide.id);
                          const onLeave = guide.status?.toLowerCase() === "on_leave";
                          return (
                          <option key={guide.id} value={guide.id} disabled={conflict || onLeave}>
                            {guide.username}{conflict ? " · Date conflict" : onLeave ? " · On leave" : guide.status?.toLowerCase() === "busy" ? " · Busy now" : ""}
                          </option>
                        );})}
                      </select>
                    </label>
                    <label className={labelClass}>
                      Required qualification
                      <select
                        className={fieldClass}
                        value={newEvent.required_qualification}
                        onChange={(event) => setField("required_qualification", event.target.value)}
                      >
                        <option value="">No qualification required</option>
                        {qualifications.map((qualification) => (
                          <option key={qualification.id} value={qualification.id}>{qualification.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className={labelClass}>
                      Required permit type
                      <select
                        className={fieldClass}
                        value={newEvent.required_permit_type}
                        onChange={(event) => setField("required_permit_type", event.target.value)}
                      >
                        <option value="">No permit type specified</option>
                        {permitTypes.map((permitType) => (
                          <option key={permitType.id} value={permitType.id}>{permitType.name}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--accent)]"
                        checked={newEvent.is_group_event}
                        onChange={(event) => setField("is_group_event", event.target.checked)}
                      />
                      Group event
                    </label>
                    <label className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--accent)]"
                        checked={newEvent.requires_permit}
                        onChange={(event) => setField("requires_permit", event.target.checked)}
                      />
                      <span className="flex items-center gap-2"><ShieldCheck size={15} /> Permit required</span>
                    </label>
                  </div>
                </form>
              )}
            </div>

            <footer className="flex flex-col-reverse gap-3 border-t border-gray-100 bg-gray-50/80 px-5 py-4 dark:border-gray-700 dark:bg-gray-800 sm:flex-row sm:justify-end sm:px-7">
              {creating ? (
                <>
                  <button
                    type="button"
                    onClick={() => { setCreating(false); setError(""); }}
                    disabled={saving}
                    className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-bold text-gray-600 transition hover:bg-white disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    form="create-booking-event"
                    disabled={saving}
                    className="rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-black text-white transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
                  >
                    {saving ? "Creating…" : "Create & assign"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={close}
                  disabled={saving}
                  className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-bold text-gray-600 transition hover:bg-white disabled:opacity-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
                >
                  Close
                </button>
              )}
            </footer>
          </Motion.div>
        </Motion.div>
      )}
    </AnimatePresence>
  );
}
