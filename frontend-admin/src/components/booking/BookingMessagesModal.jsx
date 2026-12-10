import { useCallback, useContext, useEffect, useState } from "react";
import { CalendarDays, Loader2, MessageSquare, Send, X } from "lucide-react";
import api from "../../api";
import { AuthContext } from "../../contexts/AuthContext";

const EMPTY_DATES = ["", "", ""];

export default function BookingMessagesModal({ booking, onClose }) {
  const { user } = useContext(AuthContext);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [dates, setDates] = useState(EMPTY_DATES);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [repliesDisabled, setRepliesDisabled] = useState(!booking.guest_replies_enabled);
  const [savingReplySetting, setSavingReplySetting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setRepliesDisabled(!booking.guest_replies_enabled);
  }, [booking.guest_replies_enabled]);

  const loadMessages = useCallback(async () => {
    try {
      const { data } = await api.get("api/booking-messages/", {
        params: { booking: booking.id },
      });
      setMessages(Array.isArray(data) ? data : []);
      const currentUserId = Number(user?.id || user?.user_id);
      const unread = (Array.isArray(data) ? data : []).filter(
        (message) => Number(message.recipient) === currentUserId && !message.is_read
      );
      await Promise.all(
        unread.map((message) => api.post(`api/booking-messages/${message.id}/read/`))
      );
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, [booking.id, user?.id, user?.user_id]);

  useEffect(() => {
    loadMessages();
    const timer = window.setInterval(loadMessages, 15000);
    return () => window.clearInterval(timer);
  }, [loadMessages]);

  const send = async (event) => {
    event.preventDefault();
    const dateOptions = dates.filter(Boolean);
    if (!text.trim()) {
      setError("Enter a message for the visitor.");
      return;
    }
    if (new Set(dateOptions).size !== dateOptions.length) {
      setError("Available dates must be unique.");
      return;
    }

    setSending(true);
    setError("");
    try {
      const { data } = await api.post("api/booking-messages/", {
        booking: booking.id,
        message: text.trim(),
        date_options: dateOptions,
      });
      setMessages((current) => [...current, data]);
      setText("");
      setDates(EMPTY_DATES);
    } catch (requestError) {
      const details = requestError.response?.data;
      setError(
        details?.detail ||
        Object.values(details || {}).flat().join(" ") ||
        "Could not send this message."
      );
    } finally {
      setSending(false);
    }
  };

  const updateReplySetting = async (event) => {
    const disabled = event.target.checked;
    const previousValue = repliesDisabled;
    setRepliesDisabled(disabled);
    setSavingReplySetting(true);
    setError("");
    try {
      await api.patch(`api/booking-messages/${booking.id}/reply-settings/`, {
        guest_replies_enabled: !disabled,
      });
    } catch (requestError) {
      setRepliesDisabled(previousValue);
      setError(
        requestError.response?.data?.detail ||
        "Could not update the reply setting."
      );
    } finally {
      setSavingReplySetting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/60 p-3 backdrop-blur-sm sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-messages-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-gray-900"
      >
        <header className="flex items-start justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
          <div>
            <h2 id="booking-messages-title" className="flex items-center gap-2 font-black text-gray-900 dark:text-white">
              <MessageSquare size={18} /> Booking messages · #{booking.id}
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {booking.tourist_name} · {booking.package_name}
            </p>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200">
              <input
                type="checkbox"
                checked={repliesDisabled}
                disabled={savingReplySetting}
                onChange={updateReplySetting}
                className="rounded border-gray-300 text-[var(--accent)] focus:ring-[var(--accent)]"
              />
              Disable client replies
            </label>
          </div>
          <button type="button" onClick={onClose} aria-label="Close messages" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
            <X size={18} />
          </button>
        </header>

        <div className="min-h-32 flex-1 space-y-3 overflow-y-auto p-5">
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
          {loading ? (
            <div className="flex justify-center py-8 text-gray-400"><Loader2 className="animate-spin" /></div>
          ) : messages.length ? messages.map((message) => (
            <article key={message.id} className={`max-w-[90%] rounded-2xl p-3 text-sm text-gray-900 dark:text-gray-100 ${message.sender_name === booking.tourist_name ? "bg-gray-100 dark:bg-gray-800" : "ml-auto bg-[var(--accent)]/10 dark:bg-[var(--accent)]/20"}`}>
              <p className="mb-1 text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">{message.sender_name} · {new Date(message.created_at).toLocaleString()}</p>
              <p className="whitespace-pre-wrap text-gray-900 dark:text-gray-100">{message.message}</p>
              {message.date_options?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {message.date_options.map((dateOption) => (
                    <span key={dateOption} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[var(--accent)] dark:bg-gray-900">
                      <CalendarDays size={12} /> {dateOption}
                    </span>
                  ))}
                </div>
              )}
              {message.selected_date && <p className="mt-2 font-semibold">Selected date: {message.selected_date}</p>}
            </article>
          )) : <p className="py-8 text-center text-sm text-gray-500">No messages yet. Send a note or offer alternative dates.</p>}
        </div>

        <form onSubmit={send} className="space-y-3 border-t border-gray-100 bg-gray-50 p-5 dark:border-gray-700 dark:bg-gray-800">
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="Write a message to the visitor..."
            className="w-full rounded-xl border border-gray-200 bg-white p-3 text-sm outline-none focus:border-[var(--accent)] dark:border-gray-700 dark:bg-gray-900 dark:text-white"
          />
          <div>
            <p className="mb-2 text-[10px] font-black uppercase tracking-widest text-gray-500">Alternative available dates (optional)</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {dates.map((value, index) => (
                <input
                  key={index}
                  type="date"
                  value={value}
                  onChange={(event) => setDates((current) => current.map((date, dateIndex) => dateIndex === index ? event.target.value : date))}
                  className="rounded-lg border border-gray-200 bg-white px-2 py-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white"
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={sending} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
              {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              Send message
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
