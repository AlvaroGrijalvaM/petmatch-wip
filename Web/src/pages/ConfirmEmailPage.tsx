import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "@/components/auth/AuthLayout";
import StatusMessage from "@/components/auth/StatusMessage";
import { TextField } from "@/components/auth/TextField";
import { linkClass, primaryButtonClass, secondaryButtonClass } from "@/components/auth/styles";
import { apiClient } from "@/lib/apiClient";
import { supabase } from "@/lib/supabaseClient";
import { useAuthStore } from "@/store/useAuthStore";

const resendSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Escribe tu correo electrónico.")
    .email("Escribe un correo válido, por ejemplo nombre@correo.com."),
});

type ResendValues = z.infer<typeof resendSchema>;

const iconProps = {
  viewBox: "0 0 24 24",
  className: "size-8",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

type LinkState = "cargando" | "confirmado" | "vencido" | "usado" | "pendiente";

export default function ConfirmEmailPage() {
  const [params] = useSearchParams();
  const [state, setState] = useState<LinkState>("cargando");
  const [resentTo, setResentTo] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyConfirmation() {
      const explicitState = params.get("estado");
      if (explicitState === "vencido" || explicitState === "usado" || explicitState === "pendiente") {
        if (active) setState(explicitState);
        return;
      }

      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const hashError = hashParams.get("error") || hashParams.get("error_code");
      const hashErrorDesc = (hashParams.get("error_description") ?? "").toLowerCase();

      if (hashError) {
        if (active) {
          setState(
            hashError.includes("expired") || hashErrorDesc.includes("expired")
              ? "vencido"
              : "usado"
          );
        }
        return;
      }

      const tokenHash = params.get("token_hash");
      const type = params.get("type");
      const code = params.get("code");

      try {
        if (tokenHash && (type === "signup" || type === "email")) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type,
          });
          if (error) {
            if (active) {
              setState(error.message.toLowerCase().includes("expired") ? "vencido" : "usado");
            }
            return;
          }
        } else if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            if (active) {
              setState(error.message.toLowerCase().includes("expired") ? "vencido" : "usado");
            }
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (data.session?.user?.email_confirmed_at) {
          await useAuthStore.getState().refreshContext(data.session);
          const { rol, refugio } = useAuthStore.getState();

          // RF-10: Al confirmar correo, transicionar refugio de 'correo_por_confirmar' a 'pendiente_verificacion'
          if (rol === "representante" && refugio?.estado === "correo_por_confirmar") {
            try {
              await apiClient.post("/auth/submit-shelter-request");
              await useAuthStore.getState().refreshContext(data.session);
            } catch {
              // Si ya fue enviado o requiere datos, el usuario podrá verlo en /mi-solicitud
            }
          }

          if (active) setState("confirmado");
          return;
        }

        if (data.session && !data.session.user.email_confirmed_at) {
          if (active) setState("pendiente");
          return;
        }

        if (active) setState("confirmado");
      } catch {
        if (active) setState("usado");
      }
    }

    void verifyConfirmation();

    return () => {
      active = false;
    };
  }, [params]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResendValues>({
    resolver: zodResolver(resendSchema),
    defaultValues: { email: useAuthStore.getState().user?.email ?? "" },
  });

  async function onSubmit(values: ResendValues) {
    setIsResending(true);
    try {
      await supabase.auth.resend({
        type: "signup",
        email: values.email,
        options: {
          emailRedirectTo: `${window.location.origin}/confirmar-correo`,
        },
      });
    } finally {
      // RF-02 / RNF-19: No revelar si el correo existe o ya estaba confirmado.
      setIsResending(false);
      setResentTo(values.email);
    }
  }

  if (resentTo) {
    return (
      <AuthLayout backTo="/login" backLabel="← Volver a iniciar sesión">
        <StatusMessage
          icon={
            <svg {...iconProps}>
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="m4 8 8 6 8-6" />
            </svg>
          }
          title="Te enviamos un nuevo enlace"
          actions={
            <>
              <Link to="/login" className={primaryButtonClass}>
                Ir a iniciar sesión
              </Link>
              <button type="button" onClick={() => setResentTo(null)} className={secondaryButtonClass}>
                Usar otro correo
              </button>
            </>
          }
        >
          <p>
            Si <strong className="break-all">{resentTo}</strong> tiene una cuenta pendiente de
            confirmar, recibirás un correo con un enlace nuevo.
          </p>
          <p>El enlace es de un solo uso y vence en 1 hora. Revisa también tu carpeta de spam.</p>
        </StatusMessage>
      </AuthLayout>
    );
  }

  if (state === "cargando") {
    return (
      <AuthLayout backTo="/login" backLabel="← Volver a iniciar sesión">
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Confirmando tu correo electrónico...</p>
        </div>
      </AuthLayout>
    );
  }

  if (state === "confirmado") {
    return (
      <AuthLayout backTo="/" backLabel="← Volver al inicio">
        <StatusMessage
          icon={
            <svg {...iconProps}>
              <circle cx="12" cy="12" r="9" />
              <path d="m8 12.5 2.8 2.8L16.5 9.5" />
            </svg>
          }
          title="Correo confirmado"
          actions={
            <>
              <Link to="/login" className={primaryButtonClass}>
                Iniciar sesión
              </Link>
              <Link to="/" className={secondaryButtonClass}>
                Volver al inicio
              </Link>
            </>
          }
        >
          <p>Tu cuenta ya está confirmada y puedes iniciar sesión con tu correo y contraseña.</p>
          <p>
            Si registraste un refugio, al entrar verás el estado de tu solicitud mientras el equipo
            de PetMatch la revisa.
          </p>
        </StatusMessage>
      </AuthLayout>
    );
  }

  const expired = state === "vencido";
  const pending = state === "pendiente";

  return (
    <AuthLayout backTo="/login" backLabel="← Volver a iniciar sesión">
      <div>
        <div className="anim-fade-up flex size-16 items-center justify-center rounded-full bg-white text-ink shadow-soft">
          <svg {...iconProps}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </div>
        <h1
          style={{ animationDelay: "100ms" }}
          className="anim-fade-up mt-6 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
        >
          {pending
            ? "Confirma tu correo"
            : expired
              ? "Este enlace venció"
              : "Este enlace ya se usó"}
        </h1>
        <p
          style={{ animationDelay: "200ms" }}
          className="anim-fade-up mt-3 text-base leading-7 text-ink/75"
        >
          {pending
            ? "Debes confirmar tu correo electrónico antes de continuar. Si no recibiste el enlace o ya venció, solicita uno nuevo."
            : expired
              ? "Los enlaces de confirmación duran 1 hora y este ya pasó de ese tiempo. Pide uno nuevo y te lo mandamos de inmediato."
              : "Cada enlace de confirmación solo se puede usar una vez. Si todavía no puedes iniciar sesión, pide uno nuevo."}
        </p>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
          <div style={{ animationDelay: "300ms" }} className="anim-fade-up">
            <TextField
              id="email"
              type="email"
              label="Correo electrónico"
              autoComplete="email"
              placeholder="nombre@correo.com"
              error={errors.email?.message}
              {...register("email")}
            />
          </div>
          <button
            type="submit"
            disabled={isResending}
            style={{ animationDelay: "380ms" }}
            className={`anim-fade-up ${primaryButtonClass} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {isResending ? "Enviando..." : "Reenviar enlace de confirmación"}
          </button>
        </form>

        <p
          style={{ animationDelay: "460ms" }}
          className="anim-fade-up mt-8 border-t border-ink/20 pt-6 text-sm leading-6 text-ink/80"
        >
          ¿Ya confirmaste tu correo?{" "}
          <Link to="/login" className={linkClass}>
            Inicia sesión
          </Link>
          .
        </p>
      </div>
    </AuthLayout>
  );
}