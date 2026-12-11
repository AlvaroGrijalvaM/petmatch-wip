import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SuperAdminLayout from "@/components/panel/SuperAdminLayout";
import { supabase } from "@/lib/supabase";
import { SHELTER_STATUS_LABEL, mapEnumLabel } from "@/lib/mappers";
import type { ShelterStatus } from "@/lib/types";

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const reviewButtonClass =
  "inline-flex items-center justify-center rounded-full bg-ink px-5 py-2.5 text-sm font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85 active:scale-[0.98]";

interface PendingShelterRow {
  id: string;
  nombre: string;
  ciudad: string;
  estado: ShelterStatus;
  enviada_en: string | null;
  creado_en: string;
}

export default function PendingRequestsPage() {
  const [requests, setRequests] = useState<PendingShelterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadRequests() {
      setLoading(true);
      setError(null);
      try {
        // De la más antigua a la más reciente (RF-12).
        const { data, error: reqError } = await supabase
          .from("refugios")
          .select("id, nombre, ciudad, estado, enviada_en, creado_en")
          .in("estado", ["pendiente_verificacion", "informacion_adicional_requerida"])
          .order("enviada_en", { ascending: true, nullsFirst: false });

        if (!active) return;
        if (reqError) throw reqError;

        const rows = ((data ?? []) as PendingShelterRow[]).slice().sort((a, b) => {
          const da = a.enviada_en ?? a.creado_en;
          const db = b.enviada_en ?? b.creado_en;
          return new Date(da).getTime() - new Date(db).getTime();
        });
        setRequests(rows);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "No pudimos cargar las solicitudes pendientes.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRequests();
    return () => {
      active = false;
    };
  }, []);

  return (
    <SuperAdminLayout>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="anim-fade-up eyebrow text-ink/70" style={{ animationDelay: "100ms" }}>
            Registro de refugios
          </p>
          <h1
            style={{ animationDelay: "180ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Solicitudes pendientes
          </h1>
          <p
            style={{ animationDelay: "260ms" }}
            className="anim-fade-up mt-3 max-w-xl text-base leading-7 text-ink/70"
          >
            Refugios que confirmaron su correo y esperan una decisión, de la más antigua a la más
            reciente.
          </p>
        </div>

        <span
          style={{ animationDelay: "260ms" }}
          className="anim-fade-up inline-flex items-center rounded-full bg-accent px-4 py-2 text-sm font-extrabold"
        >
          {requests.length === 1 ? "1 pendiente" : `${requests.length} pendientes`}
        </span>
      </div>

      <section
        aria-label="Lista de solicitudes pendientes"
        style={{ animationDelay: "340ms" }}
        className="anim-fade-up mt-8 rounded-[2rem] bg-white/70 p-4 shadow-soft backdrop-blur sm:p-6"
      >
        {error && (
          <p role="alert" className="mb-4 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-background">
            {error}
          </p>
        )}

        {loading ? (
          <div className="px-4 py-14 text-center font-semibold text-ink/70">
            Cargando solicitudes pendientes...
          </div>
        ) : requests.length === 0 ? (
          <div className="px-4 py-14 text-center">
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-accent text-2xl">
              ✓
            </span>
            <h2 className="mt-5 font-heading text-2xl font-bold">No hay solicitudes pendientes</h2>
            <p className="mx-auto mt-2 max-w-md leading-7 text-ink/70">
              Cuando un refugio confirme su correo y envíe su solicitud, aparecerá aquí.
            </p>
          </div>
        ) : (
          <>
            {/* Tabla en pantallas medianas y grandes */}
            <table className="hidden w-full text-left md:table">
              <caption className="sr-only">
                Solicitudes de registro de refugios pendientes de verificación
              </caption>
              <thead>
                <tr className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  <th scope="col" className="px-4 py-3">
                    Refugio
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Ciudad
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Fecha de envío
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Estado
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => {
                  const sentAt = request.enviada_en ?? request.creado_en;
                  const statusLabel = mapEnumLabel(SHELTER_STATUS_LABEL, request.estado);
                  return (
                    <tr key={request.id} className="border-t border-ink/10">
                      <th scope="row" className="px-4 py-4 font-heading text-lg font-bold">
                        {request.nombre}
                      </th>
                      <td className="px-4 py-4 font-semibold text-ink/80">{request.ciudad}</td>
                      <td className="px-4 py-4 font-semibold text-ink/80">
                        {dateFormat.format(new Date(sentAt))}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-extrabold ${
                            request.estado === "informacion_adicional_requerida"
                              ? "bg-accent-warm text-ink"
                              : "bg-accent text-ink"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <Link to={`/admin/solicitudes/${request.id}`} className={reviewButtonClass}>
                          Revisar
                          <span className="sr-only"> solicitud de {request.nombre}</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Tarjetas en celular */}
            <ul className="space-y-3 md:hidden">
              {requests.map((request) => {
                const sentAt = request.enviada_en ?? request.creado_en;
                const statusLabel = mapEnumLabel(SHELTER_STATUS_LABEL, request.estado);
                return (
                  <li key={request.id} className="rounded-2xl bg-white p-5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-heading text-xl font-bold">{request.nombre}</p>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold ${
                          request.estado === "informacion_adicional_requerida"
                            ? "bg-accent-warm text-ink"
                            : "bg-accent text-ink"
                        }`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-ink/70">{request.ciudad}</p>
                    <p className="mt-0.5 text-sm text-ink/60">
                      Enviada el {dateFormat.format(new Date(sentAt))}
                    </p>
                    <Link
                      to={`/admin/solicitudes/${request.id}`}
                      className={`${reviewButtonClass} mt-4 w-full`}
                    >
                      Revisar
                      <span className="sr-only"> solicitud de {request.nombre}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </SuperAdminLayout>
  );
}