import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ShelterAdminLayout from "@/components/panel/ShelterAdminLayout";
import ConfirmDialog from "@/components/panel/ConfirmDialog";
import {
  DONATION_TYPE_LABEL,
  DONATION_TYPE_ORDER,
  fetchActiveSponsorshipsCount,
  fetchShelterDonations,
  fetchShelterStripeInfo,
  startStripeOnboarding,
  syncStripeConnectStatus,
  unlinkStripeConnect,
  type ShelterStripeInfo,
} from "@/services/donations.service";
import { useAuthStore } from "@/store/useAuthStore";
import type { EstadoStripe } from "@/types/database";

/* Donaciones del refugio: cuenta de Stripe Connect Express (RF-47, RF-48) y dashboard de donaciones recibidas (RF-56). */

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Hermosillo",
});
const monthFormat = new Intl.DateTimeFormat("es-MX", {
  month: "long",
  year: "numeric",
  timeZone: "America/Hermosillo",
});
const moneyFormat = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const sonoraYearMonthParts = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "2-digit",
  timeZone: "America/Hermosillo",
});

const STATUS_COPY: Record<EstadoStripe, { badge: string; badgeClass: string; text: string }> = {
  sin_vincular: {
    badge: "Sin vincular",
    badgeClass: "bg-ink text-background",
    text: "Mientras no vincules tu cuenta de Stripe, los adoptantes no pueden donar a tu refugio desde la app.",
  },
  en_proceso: {
    badge: "En proceso",
    badgeClass: "bg-white",
    text: "Empezaste el alta en Stripe, pero falta terminarla. Hasta que termine, la app no permite donar a tu refugio.",
  },
  vinculada: {
    badge: "Vinculada",
    badgeClass: "bg-accent",
    text: "Los adoptantes ya pueden donar a tu refugio desde la app. El dinero llega directo a tu cuenta de Stripe.",
  },
};

function monthKeySonora(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = sonoraYearMonthParts.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return year && month ? `${year}-${month}` : "";
}

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  return monthFormat.format(new Date(Date.UTC(year, month - 1, 15, 12, 0, 0)));
}

/* Los últimos seis meses calendario en Sonora, del más reciente al más antiguo. */
function recentMonthsSonora(count: number): string[] {
  const parts = sonoraYearMonthParts.formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(year, month - 1 - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
}

const selectClass =
  "w-full rounded-2xl border-2 border-transparent bg-white px-4 py-3 font-semibold text-ink shadow-sm outline-none transition-colors focus:border-ink";

const buttonPrimary =
  "inline-flex items-center justify-center rounded-full bg-ink px-6 py-3 font-extrabold text-background transition hover:-translate-y-0.5 hover:bg-ink/85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
const buttonSecondary =
  "inline-flex items-center justify-center rounded-full border-2 border-ink/80 px-6 py-2.5 font-extrabold transition hover:bg-white/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";

function Card({ title, children, delay = "0ms" }: { title: string; children: ReactNode; delay?: string }) {
  return (
    <section
      aria-label={title}
      style={{ animationDelay: delay }}
      className="anim-fade-up rounded-[2rem] bg-white/70 p-6 shadow-soft backdrop-blur sm:p-8"
    >
      {children}
    </section>
  );
}

export default function DonationsPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const refugio = useAuthStore((state) => state.refugio);
  const refreshContext = useAuthStore((state) => state.refreshContext);
  const refugioId = refugio?.id ?? "";
  const shelterName = refugio?.nombre ?? "Mi refugio";

  const [dialog, setDialog] = useState<"vincular" | "desvincular" | "cancelar" | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [month, setMonth] = useState("");
  const handledStripeParamRef = useRef<string | null>(null);

  const stripeQuery = useQuery({
    queryKey: ["refugio", "stripe-status", refugioId],
    queryFn: () => fetchShelterStripeInfo(refugioId),
    enabled: Boolean(refugioId),
  });

  const donationsQuery = useQuery({
    queryKey: ["refugio", "donations", refugioId],
    queryFn: () => fetchShelterDonations(refugioId),
    enabled: Boolean(refugioId),
  });

  const sponsorshipsQuery = useQuery({
    queryKey: ["refugio", "sponsorships-count", refugioId],
    queryFn: () => fetchActiveSponsorshipsCount(refugioId),
    enabled: Boolean(refugioId),
  });

  const onboardingMutation = useMutation({
    mutationFn: startStripeOnboarding,
    onMutate: () => {
      setDialogError(null);
      setBanner(null);
    },
    onSuccess: (res) => {
      setDialog(null);
      window.location.assign(res.url);
    },
    onError: (err: Error) => {
      setDialogError(err.message || "No se pudo iniciar la vinculación con Stripe.");
    },
  });

  const syncMutation = useMutation({
    mutationFn: syncStripeConnectStatus,
    onMutate: () => {
      setBanner(null);
    },
    onSuccess: async (res) => {
      queryClient.setQueryData<ShelterStripeInfo>(
        ["refugio", "stripe-status", refugioId],
        (prev) => ({
          stripe_estado: res.stripe_estado,
          accountLast4: res.stripe_account_last4 ?? prev?.accountLast4 ?? null,
        })
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["refugio", "stripe-status", refugioId] }),
        refreshContext(undefined, { silent: true }),
      ]);

      if (res.stripe_estado === "vinculada") {
        setBanner({
          kind: "ok",
          text: "Tu cuenta de Stripe quedó vinculada. Los adoptantes ya pueden donar a tu refugio.",
        });
      } else if (res.stripe_estado === "en_proceso") {
        setBanner({
          kind: "ok",
          text: "Empezaste el alta en Stripe, pero aún falta completar algunos datos para habilitar cobros.",
        });
      } else {
        setBanner({
          kind: "ok",
          text: "Tu cuenta de Stripe sigue sin vincular.",
        });
      }
    },
    onError: (err: Error) => {
      setBanner({
        kind: "error",
        text: err.message || "No se pudo verificar el estado de tu cuenta en Stripe.",
      });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async (mode: "unlink" | "cancel") => {
      await unlinkStripeConnect();
      return mode;
    },
    onMutate: () => {
      setDialogError(null);
      setBanner(null);
    },
    onSuccess: async (mode) => {
      setDialog(null);
      queryClient.setQueryData<ShelterStripeInfo>(["refugio", "stripe-status", refugioId], {
        stripe_estado: "sin_vincular",
        accountLast4: null,
      });
      queryClient.setQueryData<number>(["refugio", "sponsorships-count", refugioId], 0);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["refugio", "stripe-status", refugioId] }),
        queryClient.invalidateQueries({ queryKey: ["refugio", "sponsorships-count", refugioId] }),
        refreshContext(undefined, { silent: true }),
      ]);
      setBanner({
        kind: "ok",
        text:
          mode === "cancel"
            ? "Cancelaste el alta en Stripe. Puedes iniciar la vinculación de nuevo cuando quieras."
            : "Desvinculaste tu cuenta de Stripe. La app ya no permite donar a tu refugio.",
      });
    },
    onError: (err: Error) => {
      setDialogError(err.message || "No se pudo desvincular la cuenta de Stripe.");
    },
  });

  const { mutate: triggerStripeSync } = syncMutation;

  useEffect(() => {
    const stripeParam = searchParams.get("stripe");
    if (!stripeParam) {
      handledStripeParamRef.current = null;
      return;
    }
    if (!refugioId) return;
    if (handledStripeParamRef.current === stripeParam) return;

    handledStripeParamRef.current = stripeParam;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("stripe");
    setSearchParams(nextParams, { replace: true });

    if (stripeParam === "return") {
      triggerStripeSync();
    } else if (stripeParam === "refresh") {
      setBanner({
        kind: "ok",
        text: "El enlace de Stripe expiró o quedó pendiente. Haz clic en «Continuar el alta» para generar uno nuevo.",
      });
    }
  }, [refugioId, searchParams, setSearchParams, triggerStripeSync]);

  const donations = donationsQuery.data ?? [];
  const recentMonths = useMemo(() => recentMonthsSonora(6), []);

  const filterMonths = useMemo(() => {
    const set = new Set(recentMonths);
    for (const d of donations) {
      const mk = monthKeySonora(d.fecha);
      if (mk) set.add(mk);
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [donations, recentMonths]);

  const visible = useMemo(
    () =>
      donations
        .filter((d) => !month || monthKeySonora(d.fecha) === month)
        .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()),
    [donations, month]
  );

  const total = useMemo(() => visible.reduce((sum, d) => sum + d.monto, 0), [visible]);

  const byType = useMemo(
    () =>
      DONATION_TYPE_ORDER.map((type) => {
        const items = visible.filter((d) => d.tipo === type);
        return { type, count: items.length, sum: items.reduce((s, d) => s + d.monto, 0) };
      }),
    [visible]
  );

  const byMonth = useMemo(
    () =>
      recentMonths.map((key) => {
        const sum = donations
          .filter((d) => monthKeySonora(d.fecha) === key)
          .reduce((s, d) => s + d.monto, 0);
        return { key, sum };
      }),
    [donations, recentMonths]
  );

  const maxMonth = Math.max(...byMonth.map((m) => m.sum), 1);

  const status: EstadoStripe = stripeQuery.data?.stripe_estado ?? refugio?.stripe_estado ?? "sin_vincular";
  const accountLast4 = stripeQuery.data?.accountLast4 ?? null;
  const copy = STATUS_COPY[status];
  const sponsorships = sponsorshipsQuery.data ?? 0;

  return (
    <ShelterAdminLayout>
      <p className="anim-fade-up eyebrow text-ink/70">{shelterName}</p>
      <h1
        style={{ animationDelay: "80ms" }}
        className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
      >
        Donaciones
      </h1>
      <p
        style={{ animationDelay: "160ms" }}
        className="anim-fade-up mt-3 max-w-2xl text-base leading-7 text-ink/70"
      >
        Vincula tu cuenta de Stripe y revisa lo que te donan. El dinero de cada donación va directo a tu cuenta:
        PetMatch no cobra comisión ni retiene fondos.
      </p>

      {banner && (
        <p
          role={banner.kind === "error" ? "alert" : "status"}
          className={`anim-fade-up mt-6 rounded-2xl px-5 py-3 text-sm font-bold ${
            banner.kind === "error" ? "bg-ink text-background" : "bg-accent"
          }`}
        >
          {banner.kind === "error" ? `⚠ ${banner.text}` : banner.text}
        </p>
      )}

      {/* Cuenta de Stripe (RF-47, RF-48) */}
      <div className="mt-8">
        <Card title="Cuenta de Stripe" delay="200ms">
          {stripeQuery.isLoading || syncMutation.isPending ? (
            <div className="flex items-center gap-3 py-4">
              <div className="size-6 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
              <p className="text-sm font-bold text-ink/70">
                {syncMutation.isPending
                  ? "Verificando estado de tu cuenta en Stripe..."
                  : "Consultando estado de tu cuenta de Stripe..."}
              </p>
            </div>
          ) : stripeQuery.isError ? (
            <div role="alert" className="py-2">
              <p className="font-bold text-ink">
                ⚠{" "}
                {stripeQuery.error instanceof Error
                  ? stripeQuery.error.message
                  : "No se pudo consultar el estado de Stripe."}
              </p>
              <button
                type="button"
                onClick={() => void stripeQuery.refetch()}
                className={`${buttonSecondary} mt-4 text-sm`}
              >
                Reintentar
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-heading text-2xl font-bold">Cuenta de Stripe</h2>
                  <p className="mt-1 text-sm font-semibold text-ink/60">
                    Stripe en modo prueba: no se mueve dinero real.
                  </p>
                </div>
                <span className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${copy.badgeClass}`}>
                  {copy.badge}
                </span>
              </div>

              <p className="mt-4 max-w-2xl leading-7 text-ink/75">{copy.text}</p>

              {status === "vinculada" && accountLast4 && (
                <p className="mt-3 text-sm font-bold text-ink/70">
                  Cuenta conectada: <span className="font-extrabold">acct_••••{accountLast4}</span>
                </p>
              )}

              <div className="mt-6 flex flex-wrap gap-3">
                {status === "sin_vincular" && (
                  <button
                    type="button"
                    disabled={onboardingMutation.isPending}
                    onClick={() => {
                      setDialogError(null);
                      setDialog("vincular");
                    }}
                    className={buttonPrimary}
                  >
                    Vincular cuenta de Stripe
                  </button>
                )}
                {status === "en_proceso" && (
                  <>
                    <button
                      type="button"
                      disabled={onboardingMutation.isPending || syncMutation.isPending}
                      onClick={() => {
                        setDialogError(null);
                        setDialog("vincular");
                      }}
                      className={buttonPrimary}
                    >
                      Continuar el alta
                    </button>
                    <button
                      type="button"
                      disabled={syncMutation.isPending || unlinkMutation.isPending}
                      onClick={() => syncMutation.mutate()}
                      className={buttonSecondary}
                    >
                      Verificar estado
                    </button>
                    <button
                      type="button"
                      disabled={unlinkMutation.isPending || syncMutation.isPending}
                      onClick={() => {
                        setDialogError(null);
                        setDialog("cancelar");
                      }}
                      className={buttonSecondary}
                    >
                      Cancelar alta
                    </button>
                  </>
                )}
                {status === "vinculada" && (
                  <button
                    type="button"
                    disabled={unlinkMutation.isPending}
                    onClick={() => {
                      setDialogError(null);
                      setDialog("desvincular");
                    }}
                    className={buttonSecondary}
                  >
                    Desvincular cuenta
                  </button>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Dashboard de donaciones recibidas (RF-56) */}
      <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
        <h2 className="font-heading text-3xl font-bold tracking-tight">Donaciones recibidas</h2>
        <div className="w-full sm:w-64">
          <label htmlFor="filter-month" className="mb-2 block text-sm font-extrabold">
            Mes
          </label>
          <select
            id="filter-month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className={`${selectClass} capitalize`}
          >
            <option value="">Todos los meses</option>
            {filterMonths.map((key) => (
              <option key={key} value={key}>
                {monthLabel(key)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {donationsQuery.isLoading ? (
        <div className="mt-6 flex flex-col items-center gap-3 rounded-[2rem] bg-white/70 px-6 py-16 text-center shadow-soft backdrop-blur">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Cargando donaciones recibidas...</p>
        </div>
      ) : donationsQuery.isError ? (
        <div role="alert" className="mt-6 rounded-[2rem] bg-white/70 px-6 py-14 text-center shadow-soft backdrop-blur">
          <p className="font-bold text-ink">
            ⚠{" "}
            {donationsQuery.error instanceof Error
              ? donationsQuery.error.message
              : "No se pudieron cargar las donaciones recibidas."}
          </p>
          <button
            type="button"
            onClick={() => void donationsQuery.refetch()}
            className="mt-4 rounded-full border-2 border-ink/80 px-5 py-2.5 text-sm font-extrabold transition hover:bg-white"
          >
            Reintentar
          </button>
        </div>
      ) : (
        <>
          {/* Totales: general y por tipo */}
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="anim-fade-up rounded-[1.75rem] bg-accent p-6 shadow-soft">
              <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/70">
                Total {month ? `de ${monthLabel(month)}` : "recibido"}
              </p>
              <p className="mt-2 font-heading text-3xl font-bold">{moneyFormat.format(total)}</p>
              <p className="mt-1 text-sm font-semibold text-ink/70">
                {visible.length === 1 ? "1 donación" : `${visible.length} donaciones`}
              </p>
            </div>
            {byType.map((item, index) => (
              <div
                key={item.type}
                style={{ animationDelay: `${(index + 1) * 70}ms` }}
                className="anim-fade-up rounded-[1.75rem] bg-white/70 p-6 shadow-soft backdrop-blur"
              >
                <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  {DONATION_TYPE_LABEL[item.type]}
                </p>
                <p className="mt-2 font-heading text-3xl font-bold">{moneyFormat.format(item.sum)}</p>
                <p className="mt-1 text-sm font-semibold text-ink/70">
                  {item.count === 1 ? "1 donación" : `${item.count} donaciones`}
                </p>
              </div>
            ))}
          </div>

      {/* Totales por mes */}
      <div className="mt-6">
        <Card title="Totales por mes" delay="120ms">
          <h3 className="font-heading text-xl font-bold">Total por mes</h3>
          <ul className="mt-4 space-y-3">
            {byMonth.map((item) => {
              const selected = month === item.key;
              return (
                <li
                  key={item.key}
                  className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 sm:grid-cols-[10rem_1fr_6.5rem]"
                >
                  <span className={`text-sm capitalize ${selected ? "font-extrabold" : "font-semibold text-ink/75"}`}>
                    {monthLabel(item.key)}
                  </span>
                  <span aria-hidden="true" className="h-4 overflow-hidden rounded-full bg-white">
                    <span
                      className={`block h-full rounded-full ${selected ? "bg-ink" : "bg-ink/45"}`}
                      style={{ width: `${item.sum > 0 ? (item.sum / maxMonth) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="text-right text-sm font-extrabold">{moneyFormat.format(item.sum)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Lista de donaciones */}
      <p role="status" className="mt-6 text-sm font-bold text-ink/70">
        {visible.length === 1 ? "1 donación" : `${visible.length} donaciones`}
      </p>
      <section
        aria-label="Lista de donaciones recibidas"
        className="anim-fade-up mt-3 rounded-[2rem] bg-white/70 p-4 shadow-soft backdrop-blur sm:p-6"
      >
        {visible.length === 0 ? (
          <p className="px-4 py-12 text-center font-semibold text-ink/70">
            {donations.length === 0
              ? "Aún no has recibido donaciones exitosas. Cuando lleguen, aparecerán aquí."
              : "Aún no hay donaciones en este mes. Prueba con otro mes."}
          </p>
        ) : (
          <>
            <table className="hidden w-full text-left md:table">
              <caption className="sr-only">Donaciones recibidas</caption>
              <thead>
                <tr className="text-xs font-extrabold uppercase tracking-[0.12em] text-ink/60">
                  <th scope="col" className="px-4 py-3">Fecha</th>
                  <th scope="col" className="px-4 py-3">Donante</th>
                  <th scope="col" className="px-4 py-3">Tipo</th>
                  <th scope="col" className="px-4 py-3 text-right">Monto</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((d) => (
                  <tr key={d.id} className="border-t border-ink/10">
                    <th scope="row" className="px-4 py-4 text-sm font-semibold text-ink/80">
                      {dateFormat.format(new Date(d.fecha))}
                    </th>
                    <td className="px-4 py-4 font-heading text-base font-bold">{d.donorName}</td>
                    <td className="px-4 py-4 font-semibold text-ink/80">{DONATION_TYPE_LABEL[d.tipo]}</td>
                    <td className="px-4 py-4 text-right font-extrabold">{moneyFormat.format(d.monto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="space-y-3 md:hidden">
              {visible.map((d) => (
                <li key={d.id} className="rounded-2xl bg-white p-5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-heading text-lg font-bold">{d.donorName}</p>
                    <p className="font-heading text-xl font-bold">{moneyFormat.format(d.monto)}</p>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-ink/70">{DONATION_TYPE_LABEL[d.tipo]}</p>
                  <p className="mt-0.5 text-sm text-ink/60">{dateFormat.format(new Date(d.fecha))}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <p className="mt-4 text-sm leading-6 text-ink/65">
        Aquí aparecen solo las donaciones exitosas. Es una vista de consulta: el dinero ya está en tu cuenta de Stripe.
      </p>
    </>
  )}

      <ConfirmDialog
        open={dialog === "vincular"}
        title="Completar el alta en Stripe"
        confirmLabel="Continuar a Stripe"
        isSubmitting={onboardingMutation.isPending}
        error={dialogError}
        onCancel={() => {
          if (!onboardingMutation.isPending) {
            setDialogError(null);
            setDialog(null);
          }
        }}
        onConfirm={() => onboardingMutation.mutate()}
      >
        <p>
          Stripe te pedirá los datos de tu refugio para crear tu cuenta de cobro. PetMatch no guarda tarjetas ni
          credenciales: solo el identificador de tu cuenta.
        </p>
        <p>Es una cuenta de prueba, así que no se mueve dinero real.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "desvincular"}
        title="¿Desvincular tu cuenta de Stripe?"
        confirmLabel="Desvincular"
        isSubmitting={unlinkMutation.isPending}
        error={dialogError}
        onCancel={() => {
          if (!unlinkMutation.isPending) {
            setDialogError(null);
            setDialog(null);
          }
        }}
        onConfirm={() => unlinkMutation.mutate("unlink")}
      >
        <p>Tu refugio quedará sin vincular y la app dejará de permitir donaciones hasta que vuelvas a vincularla.</p>
        <p>
          {sponsorships === 0
            ? "No tienes apadrinamientos mensuales activos."
            : sponsorships === 1
              ? "Tu apadrinamiento mensual activo se cancelará y se avisará al donante."
              : `Tus ${sponsorships} apadrinamientos mensuales activos se cancelarán y se avisará a los donantes.`}{" "}
          El historial de donaciones se conserva.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "cancelar"}
        title="¿Cancelar el alta en Stripe?"
        confirmLabel="Cancelar alta"
        isSubmitting={unlinkMutation.isPending}
        error={dialogError}
        onCancel={() => {
          if (!unlinkMutation.isPending) {
            setDialogError(null);
            setDialog(null);
          }
        }}
        onConfirm={() => unlinkMutation.mutate("cancel")}
      >
        <p>
          Se descartará el proceso actual de vinculación para que puedas iniciar uno nuevo desde cero cuando quieras.
        </p>
      </ConfirmDialog>
    </ShelterAdminLayout>
  );
}