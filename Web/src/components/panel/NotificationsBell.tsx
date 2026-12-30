import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchPanelNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  resolveNotificationHref,
} from "@/services/notifications.service";
import { useAuthStore } from "@/store/useAuthStore";
import type { NotificacionPanelRow } from "@/types/database";

const dateTimeFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Hermosillo",
});

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 0) {
    return dateTimeFormat.format(new Date(iso));
  }
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Hace un momento";
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  return dateTimeFormat.format(new Date(iso));
}

export default function NotificationsBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const userId = user?.id ?? "";
  const rol = user?.rol ?? null;

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const notificationsQuery = useQuery({
    queryKey: ["panel", "notifications", userId],
    queryFn: () => fetchPanelNotifications(userId),
    enabled: Boolean(userId && rol && rol !== "adoptante"),
  });

  const markOneMutation = useMutation({
    mutationFn: markNotificationAsRead,
    onMutate: async (notificationId) => {
      await queryClient.cancelQueries({ queryKey: ["panel", "notifications", userId] });
      const prev = queryClient.getQueryData<NotificacionPanelRow[]>(["panel", "notifications", userId]);
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<NotificacionPanelRow[]>(
        ["panel", "notifications", userId],
        (current) =>
          (current ?? []).map((item) =>
            item.id === notificationId && !item.leida_en ? { ...item, leida_en: nowIso } : item
          )
      );
      return { prev };
    },
    onError: (_err, _notificationId, context) => {
      if (context?.prev) {
        queryClient.setQueryData(["panel", "notifications", userId], context.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["panel", "notifications", userId] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => markAllNotificationsAsRead(userId),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["panel", "notifications", userId] });
      const prev = queryClient.getQueryData<NotificacionPanelRow[]>(["panel", "notifications", userId]);
      const nowIso = new Date().toISOString();
      queryClient.setQueryData<NotificacionPanelRow[]>(
        ["panel", "notifications", userId],
        (current) =>
          (current ?? []).map((item) => (item.leida_en ? item : { ...item, leida_en: nowIso }))
      );
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        queryClient.setQueryData(["panel", "notifications", userId], context.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["panel", "notifications", userId] });
    },
  });

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!user || user.rol === "adoptante") {
    return null;
  }

  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.leida_en).length;
  const unreadBadge = unreadCount > 99 ? "99+" : String(unreadCount);

  function handleItemClick(notif: NotificacionPanelRow) {
    if (!notif.leida_en) {
      markOneMutation.mutate(notif.id);
    }
    setOpen(false);
    const href = resolveNotificationHref(notif, rol);
    if (href) {
      navigate(href);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : "Notificaciones"}
        className="relative flex size-10 items-center justify-center rounded-full bg-white/60 text-ink transition-colors hover:bg-white"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-ink px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-background"
          >
            {unreadBadge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Centro de notificaciones"
          className="anim-fade-in absolute right-0 z-50 mt-2 w-[min(92vw,24rem)] rounded-[1.75rem] border border-ink/10 bg-white p-4 shadow-soft"
        >
          <div className="flex items-center justify-between gap-2 border-b border-ink/10 pb-3">
            <div>
              <h2 className="font-heading text-lg font-bold">Notificaciones</h2>
              <p className="text-xs font-semibold text-ink/60">
                {unreadCount === 0
                  ? "No tienes avisos sin leer"
                  : unreadCount === 1
                    ? "1 aviso sin leer"
                    : `${unreadCount} avisos sin leer`}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
                className="rounded-full bg-cards-2/60 px-3 py-1.5 text-xs font-extrabold text-ink transition hover:bg-cards-2 disabled:opacity-50"
              >
                {markAllMutation.isPending ? "Marcando..." : "Marcar todas como leídas"}
              </button>
            )}
          </div>

          <div className="mt-3 max-h-96 overflow-y-auto pr-1">
            {notificationsQuery.isLoading ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <div className="size-6 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
                <p className="text-xs font-bold text-ink/60">Cargando avisos...</p>
              </div>
            ) : notificationsQuery.isError ? (
              <div className="rounded-2xl bg-cards-2/30 p-4 text-center">
                <p className="text-xs font-bold text-ink">No se pudieron cargar tus avisos.</p>
                <button
                  type="button"
                  onClick={() => void notificationsQuery.refetch()}
                  className="mt-2 rounded-full border border-ink/70 px-3 py-1 text-xs font-extrabold hover:bg-white"
                >
                  Reintentar
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <p className="py-8 text-center text-sm font-semibold text-ink/60">
                No tienes notificaciones todavía.
              </p>
            ) : (
              <ul className="space-y-2">
                {notifications.map((notif) => {
                  const isUnread = !notif.leida_en;
                  return (
                    <li key={notif.id}>
                      <button
                        type="button"
                        onClick={() => handleItemClick(notif)}
                        className={`w-full rounded-2xl p-3.5 text-left transition ${
                          isUnread
                            ? "bg-accent/45 hover:bg-accent/70"
                            : "bg-ink/[0.03] hover:bg-cards-2/30"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-extrabold leading-5 text-ink">{notif.titulo}</p>
                          {isUnread && (
                            <span
                              aria-label="Sin leer"
                              className="mt-1.5 size-2.5 shrink-0 rounded-full bg-ink"
                            />
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-5 text-ink/75">{notif.cuerpo}</p>
                        <p className="mt-1.5 text-[11px] font-bold text-ink/50">
                          {formatRelativeTime(notif.creado_en)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

