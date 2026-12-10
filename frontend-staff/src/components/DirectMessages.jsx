import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AuthContext } from "../contexts/AuthContext";
import api from "../api";

const endpoint = "api/affiliate/messages/";

export default function DirectMessages() {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const targetMessageId = new URLSearchParams(location.search).get("message");
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const readInProgress = useRef(new Set());

  const loadData = useCallback(async () => {
    try {
      const [contactsResponse, messagesResponse] = await Promise.all([
        api.get(`${endpoint}contacts/`),
        api.get(endpoint),
      ]);
      const nextContacts = contactsResponse.data || [];
      const nextMessages = messagesResponse.data || [];
      setContacts(nextContacts);
      setMessages(nextMessages);
      const targetMessage = nextMessages.find((message) => String(message.id) === targetMessageId);
      const targetContactId = targetMessage
        ? String(targetMessage.sender) === String(user?.id)
          ? String(targetMessage.recipient)
          : String(targetMessage.sender)
        : "";
      setSelectedId((current) => (
        targetContactId && nextContacts.some((contact) => String(contact.id) === targetContactId)
          ? targetContactId
          : current && nextContacts.some((contact) => String(contact.id) === String(current))
          ? current
          : String(nextContacts[0]?.id || "")
      ));
      setError("");
    } catch (requestError) {
      console.error("Failed to load messages:", requestError);
      setError("Could not load messages. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [targetMessageId, user?.id]);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, [loadData]);

  const selectedContact = contacts.find((contact) => String(contact.id) === String(selectedId));
  const conversation = useMemo(() => messages.filter((message) => (
    String(message.sender) === String(selectedId) && String(message.recipient) === String(user?.id)
  ) || (
    String(message.sender) === String(user?.id) && String(message.recipient) === String(selectedId)
  )), [messages, selectedId, user?.id]);

  useEffect(() => {
    const unread = conversation.filter((message) => (
      String(message.recipient) === String(user?.id) &&
      !message.is_read &&
      !readInProgress.current.has(message.id)
    ));
    if (!unread.length) return;
    unread.forEach((message) => readInProgress.current.add(message.id));
    Promise.all(unread.map((message) => api.post(`${endpoint}${message.id}/read/`)))
      .then(() => setMessages((current) => current.map((message) => (
        unread.some((item) => item.id === message.id) ? { ...message, is_read: true } : message
      ))))
      .catch((requestError) => {
        console.error("Failed to mark messages as read:", requestError);
        unread.forEach((message) => readInProgress.current.delete(message.id));
      });
  }, [conversation, user?.id]);

  const sendMessage = async (event) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || !selectedId || sending) return;
    setSending(true);
    setError("");
    try {
      await api.post(endpoint, { recipient: Number(selectedId), message });
      setDraft("");
      await loadData();
    } catch (requestError) {
      console.error("Failed to send message:", requestError);
      setError(requestError.response?.data?.detail || "Could not send this message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-gray-50 p-4 text-gray-900 dark:bg-gray-900 dark:text-gray-100 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-5 text-2xl font-bold">Messages</h1>
        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
        <div className="grid min-h-[65vh] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900 md:grid-cols-[260px_1fr]">
          <aside className="border-b border-gray-200 dark:border-gray-800 md:border-b-0 md:border-r">
            <h2 className="border-b border-gray-200 px-4 py-3 text-sm font-bold dark:border-gray-800">Conversations</h2>
            {loading && contacts.length === 0 ? (
              <p className="p-4 text-sm text-gray-500 dark:text-gray-400">Loading...</p>
            ) : contacts.length === 0 ? (
              <p className="p-4 text-sm text-gray-500 dark:text-gray-400">No contacts available.</p>
            ) : contacts.map((contact) => (
              <button
                type="button"
                key={contact.id}
                onClick={() => setSelectedId(String(contact.id))}
                className={`block w-full border-b border-gray-100 px-4 py-3 text-left dark:border-gray-800 ${
                  String(contact.id) === String(selectedId)
                    ? "bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100"
                    : "text-gray-800 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-800"
                }`}
              >
                <span className="block font-semibold">{contact.username}</span>
                <span className="text-xs capitalize text-gray-500 dark:text-gray-400">
                  {contact.role.replaceAll("_", " ")}
                </span>
              </button>
            ))}
          </aside>

          <section className="flex min-h-[60vh] flex-col">
            <header className="border-b border-gray-200 px-4 py-3 dark:border-gray-800">
              <h2 className="font-bold">{selectedContact?.username || "Select a conversation"}</h2>
            </header>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {conversation.length === 0 ? (
                <p className="pt-8 text-center text-sm text-gray-500 dark:text-gray-400">No messages yet.</p>
              ) : conversation.map((message) => {
                const ownMessage = String(message.sender) === String(user?.id);
                return (
                  <div key={message.id} className={`flex ${ownMessage ? "justify-end" : "justify-start"}`}>
                    <article className={`max-w-[85%] rounded-2xl px-4 py-2 ${
                      ownMessage
                        ? "bg-blue-600 text-white"
                        : "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100"
                    }`}>
                      <p className="whitespace-pre-wrap break-words text-sm">{message.message}</p>
                      <time className={`mt-1 block text-[10px] ${ownMessage ? "text-blue-100" : "text-gray-500 dark:text-gray-400"}`}>
                        {new Date(message.created_at).toLocaleString()}
                      </time>
                    </article>
                  </div>
                );
              })}
            </div>
            <form onSubmit={sendMessage} className="flex gap-2 border-t border-gray-200 p-3 dark:border-gray-800">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={4000}
                placeholder={selectedContact ? "Write a message..." : "Select a conversation first"}
                disabled={!selectedId || sending}
                className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
              />
              <button
                type="submit"
                disabled={!draft.trim() || !selectedId || sending}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
