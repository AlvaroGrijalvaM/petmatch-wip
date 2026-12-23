import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "@/components/auth/AuthLayout";
import PasswordField from "@/components/auth/PasswordField";
import StatusMessage from "@/components/auth/StatusMessage";
import { primaryButtonClass, linkClass, secondaryButtonClass } from "@/components/auth/styles";
import { supabase } from "@/lib/supabaseClient";

const resetSchema = z
  .object({
    password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres."),
    confirm: z.string().min(1, "Repite tu nueva contraseña."),
  })
  .refine((values) => values.password === values.confirm, {
    path: ["confirm"],
    message: "Las contraseñas no coinciden. Escribe la misma en los dos campos.",
  });

type ResetValues = z.infer<typeof resetSchema>;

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

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [checkingLink, setCheckingLink] = useState(true);
  const [linkInvalid, setLinkInvalid] = useState(params.get("estado") === "vencido");
  const [done, setDone] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function validateRecoveryLink() {
      if (params.get("estado") === "vencido") {
        setLinkInvalid(true);
        setCheckingLink(false);
        return;
      }

      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      if (hashParams.get("error") || hashParams.get("error_code")) {
        if (active) {
          setLinkInvalid(true);
          setCheckingLink(false);
        }
        return;
      }

      const tokenHash = params.get("token_hash");
      const type = params.get("type");
      const code = params.get("code");

      try {
        if (tokenHash && type === "recovery") {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (error) {
            if (active) setLinkInvalid(true);
            return;
          }
        } else if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            if (active) setLinkInvalid(true);
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (!data.session && active) {
          setLinkInvalid(true);
        }
      } catch {
        if (active) setLinkInvalid(true);
      } finally {
        if (active) setCheckingLink(false);
      }
    }

    void validateRecoveryLink();

    return () => {
      active = false;
    };
  }, [params]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirm: "" },
  });

  async function onSubmit(values: ResetValues) {
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: values.password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes("expired") || lower.includes("invalid") || lower.includes("session")) {
          setLinkInvalid(true);
        } else {
          setSubmitError("No se pudo actualizar tu contraseña. Verifica que tenga al menos 8 caracteres.");
        }
        return;
      }

      await supabase.auth.signOut();
      setDone(true);
    } catch {
      setSubmitError("Ocurrió un error de conexión. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout backTo="/login" backLabel="← Volver a iniciar sesión">
      {checkingLink ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="size-10 animate-spin rounded-full border-4 border-ink/20 border-t-ink" />
          <p className="text-sm font-bold text-ink/70">Validando enlace de recuperación...</p>
        </div>
      ) : linkInvalid ? (
        <StatusMessage
          icon={
            <svg {...iconProps}>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          }
          title="Este enlace ya no es válido"
          actions={
            <>
              <Link to="/olvide-contrasena" className={primaryButtonClass}>
                Pedir un nuevo enlace
              </Link>
              <Link to="/login" className={secondaryButtonClass}>
                Volver a iniciar sesión
              </Link>
            </>
          }
        >
          <p>
            Los enlaces de recuperación se pueden usar una sola vez y vencen después de 1 hora.
            Pide uno nuevo para continuar.
          </p>
        </StatusMessage>
      ) : done ? (
        <StatusMessage
          icon={
            <svg {...iconProps}>
              <circle cx="12" cy="12" r="9" />
              <path d="m8 12.5 2.8 2.8L16.5 9.5" />
            </svg>
          }
          title="Contraseña actualizada"
          actions={
            <Link to="/login" className={primaryButtonClass}>
              Iniciar sesión
            </Link>
          }
        >
          <p>Ya puedes entrar con tu nueva contraseña. La anterior dejó de funcionar.</p>
        </StatusMessage>
      ) : (
        <div>
          <p className="anim-fade-up eyebrow text-ink/70" style={{ animationDelay: "100ms" }}>
            Recuperar acceso
          </p>
          <h1
            style={{ animationDelay: "180ms" }}
            className="anim-fade-up mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Crea tu nueva contraseña
          </h1>
          <p
            style={{ animationDelay: "260ms" }}
            className="anim-fade-up mt-3 text-base leading-7 text-ink/70"
          >
            Elige una contraseña que no hayas usado antes. Úsala para iniciar sesión desde ahora.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
            {submitError && (
              <p role="alert" className="anim-error rounded-2xl bg-white px-5 py-3.5 text-sm font-bold">
                ⚠ {submitError}
              </p>
            )}

            <div style={{ animationDelay: "350ms" }} className="anim-fade-up">
              <PasswordField
                id="password"
                label="Nueva contraseña"
                autoComplete="new-password"
                placeholder="Mínimo 8 caracteres"
                hint="Mínimo 8 caracteres."
                error={errors.password?.message}
                {...register("password")}
              />
            </div>

            <div style={{ animationDelay: "430ms" }} className="anim-fade-up">
              <PasswordField
                id="confirm"
                label="Repite la contraseña"
                autoComplete="new-password"
                placeholder="Escríbela otra vez"
                error={errors.confirm?.message}
                {...register("confirm")}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              style={{ animationDelay: "510ms" }}
              className={`anim-fade-up ${primaryButtonClass} disabled:cursor-not-allowed disabled:opacity-60`}
            >
              {isSubmitting ? "Guardando..." : "Guardar contraseña"}
            </button>
          </form>

          <p
            style={{ animationDelay: "590ms" }}
            className="anim-fade-up mt-8 border-t border-ink/20 pt-6 text-sm leading-6 text-ink/80"
          >
            Este enlace es de un solo uso y vence 1 hora después de haberlo pedido. ¿Venció?{" "}
            <Link to="/olvide-contrasena" className={linkClass}>
              Pide uno nuevo
            </Link>
            .
          </p>
        </div>
      )}
    </AuthLayout>
  );
}