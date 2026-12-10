import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CalendarDays, Loader2, MessageSquare, Send, X } from "lucide-react";
import api from "../api";
import { AuthContext } from "./Auth";

export default function MessagesModal() {
  const { user, isAuthenticated } = useContext(AuthContext);
  const [messages, setMessages] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeBookingId, setActiveBookingId] = useState(null);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const userId = Number(user?.id || user?.user_id);

  const loadMessages = useCallback(async (showLoading = false) => {
    if (!isAuthenticated) return;
    if (showLoading) setLoading(true);
    try {
      const { data } = await api.get("api/booking-messages/");
      setMessages(Array.isArray(data) ? data : []);
      setError("");
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Could not load messages.");
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    loadMessages();
    const timer = window.setInterval(() => loadMessages(), 30000);
    return () => window.clearInterval(timer);
  }, [loadMessages]);

  const conversations = useMemo(() => {
    const grouped = new Map();
    for (const message of messages) {
      const id = Number(message.booking);
      if (!grouped.has(id)) grouped.set(id, []);
      grouped.get(id).push(message);
    }
    return Array.from(grouped, ([bookingId, items]) => ({
      bookingId,
      packageName: items[items.length - 1]?.package_name || `Booking #${bookingId}`,
      messages: items,
    })).sort((a, b) => new Date(b.messages[b.messages.length - 1].created_at) - new Date(a.messages[a.messages.length - 1].created_at));
  }, [messages]);

  const unreadCount = messages.filter(
    (message) => Number(message.recipient) === userId && !message.is_read
  ).length;
  const activeConversation = conversations.find(
    (conversation) => conversation.bookingId === activeBookingId
  );
  const guestRepliesEnabled = Boolean(
    activeConversation?.messages[activeConversation.messages.length - 1]?.guest_replies_enabled
  );

  const openConversation = async (bookingId) => {
    setActiveBookingId(bookingId);
    setReply("");
    const unread = messages.filter(
      (message) =>
        Number(message.booking) === bookingId &&
        Number(message.recipient) === userId &&
        !message.is_read
    );
    if (!unread.length) return;
    try {
      await Promise.all(
        unread.map((message) => api.post(`api/booking-messages/${message.id}/read/`))
      );
      setMessages((current) => current.map((message) =>
        unread.some((item) => item.id === message.id)
          ? { ...message, is_read: true }
          : message
      ));
    } catch (requestError) {
      setError(requestError.response?.data?.detail || "Could not mark messages as read.");
    }
  };

  const sendReply = async ({ bookingId, message, replyTo, selectedDate }) => {
    setSending(true);
    setError("");
    try {
      const { data } = await api.post("api/booking-messages/", {
        booking: bookingId,
        message,
        reply_to: replyTo,
        selected_date: selectedDate,
      });
      setMessages((current) => [...current, data]);
      setReply("");
    } catch (requestError) {
      const details = requestError.response?.data;
      setError(
        details?.detail ||
        Object.values(details || {}).flat().join(" ") ||
        "Could not send your reply."
      );
    } finally {
      setSending(false);
    }
  };

  const submitReply = async (event) => {
    event.preventDefault();
    if (!activeConversation || !reply.trim()) return;
    await sendReply({
      bookingId: activeConversation.bookingId,
      message: reply.trim(),
    });
  };

  if (!isAuthenticated) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          loadMessages(true);
        }}
        aria-label={`Messages${unreadCount ? `, ${unreadCount} unread` : ""}`}
        title="Messages"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--accent)] transition hover:bg-gray-100 dark:hover:bg-gray-800"
      >
        <MessageSquare size={21} />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-gray-950/60 p-3 text-gray-900 backdrop-blur-sm dark:text-gray-100 sm:p-6">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="messages-modal-title"
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white text-gray-900 shadow-2xl dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100"
          >
            <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-gray-700">
              <h2 id="messages-modal-title" className="flex items-center gap-2 font-black text-gray-900 dark:text-white">
                <MessageSquare size={19} /> Messages
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close messages" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
                <X size={18} />
              </button>
            </header>

            <div className="grid min-h-0 flex-1 md:grid-cols-[230px_1fr]">
              <nav aria-label="Booking conversations" className="max-h-40 overflow-y-auto border-b border-gray-100 dark:border-gray-700 md:max-h-none md:border-b-0 md:border-r">
                {conversations.map((conversation) => {
                  const unread = conversation.messages.some(
                    (message) => Number(message.recipient) === userId && !message.is_read
                  );
                  return (
                    <button
                      type="button"
                      key={conversation.bookingId}
                      onClick={() => openConversation(conversation.bookingId)}
                      className={`flex w-full items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 text-left text-sm dark:border-gray-800 ${activeBookingId === conversation.bookingId ? "bg-[var(--accent)]/10" : "hover:bg-gray-50 dark:hover:bg-gray-800"}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-bold text-gray-800 dark:text-gray-100">{conversation.packageName}</span>
                        <span className="block text-xs text-gray-500">Booking #{conversation.bookingId}</span>
                      </span>
                      {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />}
                    </button>
                  );
                })}
                {!conversations.length && !loading && (
                  <p className="p-5 text-center text-sm text-gray-500 dark:text-gray-400">No messages yet.</p>
                )}
              </nav>

              <div className="flex min-h-0 flex-col">
                {error && <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
                {loading ? (
                  <div className="flex flex-1 items-center justify-center text-gray-400"><Loader2 className="animate-spin" /></div>
                ) : activeConversation ? (
                  <>
                    <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                      {activeConversation.messages.map((message) => {
                        const sentByUser = Number(message.sender) === userId;
                        return (
                          <article key={message.id} className={`max-w-[90%] rounded-2xl p-3 text-sm text-gray-900 dark:text-gray-100 ${sentByUser ? "ml-auto bg-[var(--accent)]/10 dark:bg-[var(--accent)]/20" : "bg-gray-100 dark:bg-gray-800"}`}>
                            <p className="mb-1 text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400">{message.sender_name} · {new Date(message.created_at).toLocaleString()}</p>
                            <p className="whitespace-pre-wrap text-gray-900 dark:text-gray-100">{message.message}</p>
                            {!sentByUser && guestRepliesEnabled && message.date_options?.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-2">
                                {message.date_options.map((dateOption) => (
                                  <button
                                    type="button"
                                    key={dateOption}
                                    disabled={sending}
                                    onClick={() => sendReply({
                                      bookingId: activeConversation.bookingId,
                                      replyTo: message.id,
                                      selectedDate: dateOption,
                                      message: `I would like to book ${dateOption}.`,
                                    })}
                                    className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[var(--accent)] hover:opacity-80 disabled:opacity-50 dark:bg-gray-900"
                                  >
                                    <CalendarDays size={13} /> Choose {dateOption}
                                  </button>
                                ))}
                              </div>
                            )}
                            {message.selected_date && <p className="mt-2 font-semibold">Selected date: {message.selected_date}</p>}
                          </article>
                        );
                      })}
                    </div>
                    {guestRepliesEnabled ? (
                      <form onSubmit={submitReply} className="flex items-end gap-2 border-t border-gray-100 p-4 dark:border-gray-700">
                        <textarea
                          rows={2}
                          maxLength={4000}
                          value={reply}
                          onChange={(event) => setReply(event.target.value)}
                          placeholder="Write a reply..."
                          className="min-h-12 flex-1 resize-y rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-900 outline-none focus:border-[var(--accent)] dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                        />
                        <button type="submit" disabled={sending || !reply.trim()} aria-label="Send reply" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-4 font-bold text-white disabled:opacity-50">
                          {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                          <span className="hidden sm:inline">Send</span>
                        </button>
                      </form>
                    ) : (
                      <p className="border-t border-gray-100 p-4 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
                        Cannot reply to this conversation.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-gray-500 dark:text-gray-400">
                    Choose a booking conversation to read and reply.
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
