import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import api from "../api";
import { AuthContext } from "../contexts/AuthContext";

const endpoint = "api/affiliate/messages/";

export default function AffiliateMessages() {
  const { user } = useContext(AuthContext);
  const location = useLocation();
  const targetMessageId = new URLSearchParams(location.search).get("message");
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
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
      console.error("Failed to load affiliate messages:", requestError);
      setError("Could not load messages.");
    }
  }, [targetMessageId, user?.id]);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, [loadData]);

  const conversation = useMemo(() => messages.filter((message) => (
    (String(message.sender) === String(selectedId) && String(message.recipient) === String(user?.id)) ||
    (String(message.sender) === String(user?.id) && String(message.recipient) === String(selectedId))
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

  const send = async (event) => {
    event.preventDefault();
    const message = draft.trim();
    if (!message || !selectedId) return;
    try {
      await api.post(endpoint, { recipient: Number(selectedId), message });
      setDraft("");
      await loadData();
    } catch (requestError) {
      console.error("Failed to send affiliate message:", requestError);
      setError(requestError.response?.data?.detail || "Could not send this message.");
    }
  };

  return (
    <main className="p-4 text-gray-900 dark:text-gray-100 sm:p-6">
      <h1 className="mb-5 text-2xl font-bold">Affiliate messages</h1>
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p>}
      <div className="grid min-h-[65vh] overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900 md:grid-cols-[260px_1fr]">
        <aside className="border-b border-gray-200 dark:border-gray-800 md:border-b-0 md:border-r">
          <h2 className="border-b border-gray-200 p-4 text-sm font-bold dark:border-gray-800">Contacts</h2>
          {contacts.map((contact) => (
            <button
              type="button"
              key={contact.id}
              onClick={() => setSelectedId(String(contact.id))}
              className={`block w-full border-b border-gray-100 p-4 text-left dark:border-gray-800 ${
                String(contact.id) === String(selectedId)
                  ? "bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100"
                  : "hover:bg-gray-50 dark:hover:bg-gray-800"
              }`}
            >
              <span className="block font-semibold">{contact.username}</span>
              <span className="text-xs capitalize text-gray-500 dark:text-gray-400">{contact.role.replaceAll("_", " ")}</span>
            </button>
          ))}
          {contacts.length === 0 && <p className="p-4 text-sm text-gray-500 dark:text-gray-400">No affiliate contacts.</p>}
        </aside>
        <section className="flex min-h-[60vh] flex-col">
          <h2 className="border-b border-gray-200 p-4 font-bold dark:border-gray-800">
            {contacts.find((contact) => String(contact.id) === String(selectedId))?.username || "Conversation"}
          </h2>
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            {conversation.map((message) => {
              const own = String(message.sender) === String(user?.id);
              return (
                <div key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
                  <article className={`max-w-[85%] rounded-2xl px-4 py-2 ${own ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-900 dark:bg-gray-800 dark:text-gray-100"}`}>
                    <p className="whitespace-pre-wrap break-words text-sm">{message.message}</p>
                    <time className={`mt-1 block text-[10px] ${own ? "text-blue-100" : "text-gray-500 dark:text-gray-400"}`}>{new Date(message.created_at).toLocaleString()}</time>
                  </article>
                </div>
              );
            })}
            {conversation.length === 0 && <p className="pt-8 text-center text-sm text-gray-500 dark:text-gray-400">No messages yet.</p>}
          </div>
          <form onSubmit={send} className="flex gap-2 border-t border-gray-200 p-3 dark:border-gray-800">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={4000}
              placeholder="Write a message..."
              disabled={!selectedId}
              className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
            />
            <button type="submit" disabled={!draft.trim() || !selectedId} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Send</button>
          </form>
        </section>
      </div>
    </main>
  );
}
