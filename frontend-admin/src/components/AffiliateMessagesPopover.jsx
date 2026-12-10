import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../contexts/AuthContext";
import api from "../api";

const endpoint = "api/affiliate/messages/";

export default function AffiliateMessagesPopover({ onNavigate }) {
  const { user } = useContext(AuthContext);
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [contactsResponse, messagesResponse] = await Promise.all([
        api.get(`${endpoint}contacts/`),
        api.get(endpoint),
      ]);
      setContacts(contactsResponse.data || []);
      setMessages(messagesResponse.data || []);
      setError("");
    } catch (requestError) {
      console.error("Failed to load message preview:", requestError);
      setError("Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, [loadData]);

  const conversations = useMemo(() => {
    const contactById = new Map(contacts.map((contact) => [String(contact.id), contact]));
    const latestByContact = new Map();

    messages.forEach((message) => {
      const contactId = String(message.sender) === String(user?.id)
        ? String(message.recipient)
        : String(message.sender);
      if (!contactById.has(contactId)) return;

      const current = latestByContact.get(contactId);
      if (!current || Date.parse(message.created_at) > Date.parse(current.created_at)) {
        latestByContact.set(contactId, message);
      }
    });

    return [...latestByContact.entries()]
      .map(([contactId, latestMessage]) => ({
        contact: contactById.get(contactId),
        latestMessage,
        unreadCount: messages.filter((message) => (
          String(message.sender) === contactId &&
          String(message.recipient) === String(user?.id) &&
          !message.is_read
        )).length,
      }))
      .sort((a, b) => Date.parse(b.latestMessage.created_at) - Date.parse(a.latestMessage.created_at))
      .slice(0, 5);
  }, [contacts, messages, user?.id]);

  return (
    <div className="absolute right-0 top-full z-[60] mt-2 w-[min(90vw,24rem)] overflow-hidden rounded-xl border border-gray-200 bg-white text-gray-900 shadow-xl dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
        <h2 className="font-semibold">Messages</h2>
        <Link
          to="/affiliate-messages"
          onClick={onNavigate}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-blue-700 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-gray-700"
        >
          Expand
          <span aria-hidden="true">↗</span>
        </Link>
      </div>

      {error ? (
        <p role="alert" className="px-4 py-6 text-center text-sm text-red-600 dark:text-red-300">{error}</p>
      ) : loading ? (
        <p className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">Loading messages...</p>
      ) : conversations.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">No messages yet.</p>
      ) : (
        <ul className="max-h-96 overflow-y-auto">
          {conversations.map(({ contact, latestMessage, unreadCount }) => {
            const ownMessage = String(latestMessage.sender) === String(user?.id);
            return (
              <li key={contact.id}>
                <Link
                  to={`/affiliate-messages?message=${latestMessage.id}`}
                  onClick={onNavigate}
                  className="block border-b border-gray-100 px-4 py-3 last:border-b-0 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-700"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-semibold">{contact.username}</span>
                    <time className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                      {new Date(latestMessage.created_at).toLocaleDateString()}
                    </time>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <p className="truncate text-sm text-gray-600 dark:text-gray-300">
                      {ownMessage ? "You: " : ""}{latestMessage.message}
                    </p>
                    {unreadCount > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 px-1 text-xs font-semibold text-white">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
