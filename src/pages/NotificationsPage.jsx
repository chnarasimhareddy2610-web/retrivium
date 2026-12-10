import { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  fetchMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  normalizeDbNotification,
} from "../lib/notificationService";
import { useRealtimeRefresh } from "../hooks/useRealtimeRefresh";
import { formatApiErrorMessage } from "../lib/apiClient";
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  useToast,
} from "../components/ui";

const NOTIFICATIONS_REALTIME_TABLES = [
  { table: "claims" },
  { table: "notifications" },
];

async function loadNotificationsData(userId, setDbNotes, setError, setLoading) {
  if (!userId) {
    setLoading(false);
    return;
  }
  setLoading(true);
  setError("");
  try {
    const rows = await fetchMyNotifications(userId);
    setDbNotes(rows.map(normalizeDbNotification));
  } catch (err) {
    console.warn("Error fetching notifications from DB:", err.message);
    setError(formatApiErrorMessage(err, "Could not load latest notifications from server."));
  } finally {
    setLoading(false);
  }
}

function getNotificationIcon(type) {
  if (type === "match") {
    return {
      icon: "troubleshoot",
      iconColor: "text-[#3FD8E8]",
      bgColor: "bg-[#3FD8E8]/15 border border-[#3FD8E8]/35",
    };
  }
  if (type === "claim_approved" || type === "item_returned" || type === "item_handed_over") {
    return {
      icon: "verified",
      iconColor: "text-[#2FBF8A]",
      bgColor: "bg-[#2FBF8A]/15 border border-[#2FBF8A]/35",
    };
  }
  if (type === "info_requested" || type === "claim_rejected") {
    return {
      icon: "info",
      iconColor: "text-[#E5484D]",
      bgColor: "bg-[#E5484D]/15 border border-[#E5484D]/35",
    };
  }
  return {
    icon: "notifications",
    iconColor: "text-[#5B93FF]",
    bgColor: "bg-[#2563EB]/15 border border-[#5B93FF]/35",
  };
}

function NotificationRow({ note, onMarkRead }) {
  const { icon, iconColor, bgColor } = getNotificationIcon(note.type);

  return (
    <div
      className={`rounded-[12px] border transition-colors p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        note.read
          ? "bg-[#121A2E]/70 border-[#2A3656]"
          : "bg-[#121A2E] border-[#5B93FF]/50 shadow-sm shadow-[#2563EB]/10"
      }`}
    >
      <Link
        to={note.link || "/browse"}
        onClick={() => onMarkRead(note.id, note.read)}
        className="flex items-start gap-3.5 min-w-0 flex-1 group"
      >
        <div className="flex-shrink-0 mt-0.5 relative">
          <div className={`w-10 h-10 rounded-[10px] ${bgColor} flex items-center justify-center`}>
            <span className={`material-symbols-outlined text-[20px] ${iconColor}`} aria-hidden="true">
              {icon}
            </span>
          </div>
          {!note.read && (
            <span
              aria-label="Unread notification"
              className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#3FD8E8] border-2 border-[#121A2E]"
            />
          )}
        </div>

        <div className="flex flex-col min-w-0 flex-1">
          <p className="font-heading text-[16px] font-semibold text-[#EAF0FB] group-hover:text-[#5B93FF] transition-colors">
            {note.title}
          </p>
          <p className="text-[14px] text-[#9AA8C3] mt-0.5 leading-relaxed">{note.message}</p>
          <p className="font-mono text-[12px] text-[#9AA8C3] mt-1.5 tabular-nums">
            {note.time}
          </p>
        </div>
      </Link>

      <div className="flex items-center justify-end gap-2 flex-shrink-0">
        {!note.read && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onMarkRead(note.id, note.read)}
          >
            Mark read
          </Button>
        )}
        <Link to={note.link || "/browse"} onClick={() => onMarkRead(note.id, note.read)}>
          <Button variant="secondary" size="sm">
            Open
          </Button>
        </Link>
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [dbNotes, setDbNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const userId = user?.id;

  useEffect(() => {
    loadNotificationsData(userId, setDbNotes, setError, setLoading);
  }, [userId]);

  const refreshNotificationsLive = useCallback(() => {
    loadNotificationsData(userId, setDbNotes, setError, setLoading);
  }, [userId]);

  useRealtimeRefresh({
    userId,
    channelKey: "notifications-page-sync",
    tables: NOTIFICATIONS_REALTIME_TABLES,
    onRefresh: refreshNotificationsLive,
  });

  const handleMarkAllRead = async () => {
    if (!userId || actionLoading) return;
    setActionLoading(true);
    try {
      await markAllNotificationsRead(userId);
      setDbNotes((prev) => prev.map((n) => ({ ...n, read: true })));
      addToast({ title: "All notifications marked as read", variant: "success" });
    } catch (err) {
      console.warn("Failed to mark all as read:", err.message);
      addToast({
        title: "Could not update notifications",
        description: formatApiErrorMessage(err, "Please try again."),
        variant: "error",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkSingleRead = async (id, isRead) => {
    if (isRead || !userId) return;
    try {
      await markNotificationRead(id, userId);
      setDbNotes((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch (err) {
      console.warn("Failed to mark notification read:", err.message);
    }
  };

  const unreadNotes = useMemo(() => dbNotes.filter((n) => !n.read), [dbNotes]);
  const readNotes = useMemo(() => dbNotes.filter((n) => n.read), [dbNotes]);

  return (
    <div className="w-full max-w-4xl mx-auto px-4 md:px-6 py-6 pb-24 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2A3656] pb-5">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#3FD8E8] mb-1">
            Campus Updates
          </p>
          <div className="flex items-center gap-3">
            <h1 className="font-heading text-[28px] sm:text-[32px] font-bold text-[#EAF0FB] leading-tight">
              Notifications
            </h1>
            {unreadNotes.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#3FD8E8]/15 border border-[#3FD8E8]/40 text-[#3FD8E8] font-mono text-[12px] font-semibold tabular-nums">
                {unreadNotes.length} unread
              </span>
            )}
          </div>
          <p className="text-[15px] text-[#9AA8C3] mt-1">
            Claim status decisions, match alerts, and handover updates.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={actionLoading}
          disabled={unreadNotes.length === 0 || actionLoading}
          onClick={handleMarkAllRead}
          icon={<span className="material-symbols-outlined text-[18px]">done_all</span>}
        >
          {actionLoading ? "Updating…" : "Mark all as read"}
        </Button>
      </div>

      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((k) => (
            <Skeleton key={k} className="h-24 rounded-[12px]" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Could not load notifications"
          message={error}
          onRetry={refreshNotificationsLive}
        />
      ) : dbNotes.length === 0 ? (
        <EmptyState
          icon="notifications_off"
          title="No notifications yet"
          description="Updates about matching reports and ownership claims will appear here."
          action={
            <Link to="/browse">
              <Button variant="primary" size="sm">
                Browse Campus Feed
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          {unreadNotes.length > 0 && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[#3FD8E8]">
                  Unread ({unreadNotes.length})
                </h2>
              </div>
              <div className="flex flex-col gap-2.5">
                {unreadNotes.map((note) => (
                  <NotificationRow
                    key={note.id}
                    note={note}
                    onMarkRead={handleMarkSingleRead}
                  />
                ))}
              </div>
            </section>
          )}

          {readNotes.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[#9AA8C3]">
                {unreadNotes.length > 0 ? `Earlier (${readNotes.length})` : `All Updates (${readNotes.length})`}
              </h2>
              <div className="flex flex-col gap-2.5">
                {readNotes.map((note) => (
                  <NotificationRow
                    key={note.id}
                    note={note}
                    onMarkRead={handleMarkSingleRead}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
