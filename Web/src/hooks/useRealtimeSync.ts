import { useEffect, useRef } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/store/useAuthStore";

const DEBOUNCE_MS = 250;

export function useRealtimeSync(): void {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const rol = useAuthStore((state) => state.rol);
  const refugio = useAuthStore((state) => state.refugio);
  const isInitialized = useAuthStore((state) => state.isInitialized);
  const refreshContext = useAuthStore((state) => state.refreshContext);

  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const userId = user?.id ?? "";
  const refugioId = refugio?.id ?? "";

  useEffect(() => {
    if (!isInitialized || !userId || !rol || rol === "adoptante") {
      return;
    }

    const timers = timersRef.current;

    function scheduleInvalidate(queryKey: QueryKey) {
      const keyStr = `inv:${JSON.stringify(queryKey)}`;
      const existing = timers.get(keyStr);
      if (existing) clearTimeout(existing);
      timers.set(
        keyStr,
        setTimeout(() => {
          timers.delete(keyStr);
          void queryClient.invalidateQueries({ queryKey });
        }, DEBOUNCE_MS)
      );
    }

    function scheduleMany(keys: QueryKey[]) {
      for (const key of keys) {
        scheduleInvalidate(key);
      }
    }

    function scheduleRefreshContext() {
      const keyStr = "auth:refresh-context";
      const existing = timers.get(keyStr);
      if (existing) clearTimeout(existing);
      timers.set(
        keyStr,
        setTimeout(() => {
          timers.delete(keyStr);
          void refreshContext(undefined, { silent: true });
        }, DEBOUNCE_MS)
      );
    }

    const channel = supabase.channel(`panel-realtime-${userId}`);

    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "notificaciones",
        filter: `usuario_id=eq.${userId}`,
      },
      (payload) => {
        scheduleInvalidate(["panel", "notifications", userId]);

        const nextRow = payload.new as { tipo?: string } | null;
        if (nextRow?.tipo === "donacion_recibida" && refugioId) {
          scheduleMany([
            ["refugio", "home-summary", refugioId],
            ["refugio", "donations", refugioId],
            ["refugio", "sponsorships-count", refugioId],
          ]);
        }
      }
    );

    if (rol === "representante" || rol === "admin_refugio") {
      channel.on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "refugios",
          filter: `responsable_id=eq.${userId}`,
        },
        () => {
          scheduleRefreshContext();
          scheduleInvalidate(["panel", "my-shelter-request", userId]);
          if (refugioId) {
            scheduleInvalidate(["refugio", "stripe-status", refugioId]);
          }
        }
      );
    }

    if (rol === "admin_refugio" && refugioId) {
      channel
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "solicitudes_adopcion",
            filter: `refugio_id=eq.${refugioId}`,
          },
          () => {
            scheduleMany([
              ["refugio", "home-summary", refugioId],
              ["refugio", "adoptions", refugioId],
              ["refugio", "adoption-detail"],
              ["refugio", "interview-candidates", refugioId],
              ["refugio", "deliveries", refugioId],
            ]);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "entrevistas",
            filter: `refugio_id=eq.${refugioId}`,
          },
          () => {
            scheduleMany([
              ["refugio", "interviews", refugioId],
              ["refugio", "scheduled-interviews", refugioId],
              ["refugio", "interview-candidates", refugioId],
              ["refugio", "follow-ups", refugioId],
              ["refugio", "adoption-detail"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "hitos",
          },
          () => {
            scheduleMany([
              ["refugio", "home-summary", refugioId],
              ["refugio", "follow-ups", refugioId],
              ["refugio", "adoption-detail"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "mascotas",
            filter: `refugio_id=eq.${refugioId}`,
          },
          () => {
            scheduleMany([
              ["refugio", "pets", refugioId],
              ["refugio", "pet"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "adopciones",
            filter: `refugio_id=eq.${refugioId}`,
          },
          () => {
            scheduleMany([
              ["refugio", "home-summary", refugioId],
              ["refugio", "deliveries", refugioId],
              ["refugio", "follow-ups", refugioId],
              ["refugio", "adoptions", refugioId],
              ["refugio", "adoption-detail"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "donaciones",
            filter: `refugio_id=eq.${refugioId}`,
          },
          () => {
            scheduleMany([
              ["refugio", "home-summary", refugioId],
              ["refugio", "donations", refugioId],
              ["refugio", "sponsorships-count", refugioId],
            ]);
          }
        );
    }

    if (rol === "super_admin") {
      channel
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "refugios" },
          () => {
            scheduleMany([
              ["superadmin", "dashboard-stats"],
              ["superadmin", "pending-requests"],
              ["superadmin", "active-shelters"],
              ["superadmin", "shelter-request-detail"],
              ["superadmin", "logs"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "entrevistas" },
          () => {
            scheduleMany([
              ["superadmin", "dashboard-stats"],
              ["superadmin", "interviews"],
              ["superadmin", "logs"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "solicitudes_adopcion" },
          () => {
            scheduleMany([
              ["superadmin", "dashboard-stats"],
              ["superadmin", "deliveries"],
              ["superadmin", "logs"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "hitos" },
          () => {
            scheduleMany([
              ["superadmin", "dashboard-stats"],
              ["superadmin", "logs"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "adopciones" },
          () => {
            scheduleMany([
              ["superadmin", "dashboard-stats"],
              ["superadmin", "deliveries"],
              ["superadmin", "logs"],
            ]);
          }
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "donaciones" },
          () => {
            scheduleMany([
              ["superadmin", "dashboard-stats"],
              ["superadmin", "donations"],
              ["superadmin", "logs"],
            ]);
          }
        );
    }

    channel.subscribe();

    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      void supabase.removeChannel(channel);
    };
  }, [isInitialized, userId, rol, refugioId, queryClient, refreshContext]);
}

