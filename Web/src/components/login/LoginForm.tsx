import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Escribe tu correo electrónico.")
    .email("Escribe un correo válido, por ejemplo nombre@correo.com."),
  password: z.string().min(1, "Escribe tu contraseña."),
});

type LoginValues = z.infer<typeof loginSchema>;

const inputClass =
  "w-full rounded-2xl border-2 bg-white px-5 py-3.5 font-semibold text-ink shadow-sm outline-none transition-colors placeholder:font-normal placeholder:text-ink/40 focus:border-ink";

export default function LoginForm() {
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resentNotice, setResentNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { signIn, signOut } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginValues) {
    setAuthError(null);
    setUnconfirmedEmail(null);
    setResentNotice(null);
    setSubmitting(true);
    try {
      const res = await signIn(values.email, values.password);
      if (res.error) {
        if (/email not confirmed/i.test(res.error)) {
          setUnconfirmedEmail(values.email.trim());
          setAuthError("Tu correo electrónico aún no está confirmado. Revisa tu bandeja o solicita un nuevo enlace.");
          return;
        }
        setAuthError("Correo o contraseña incorrectos.");
        return;
      }

      if (res.role === "super_admin") {
        navigate("/admin/inicio", { replace: true });
      } else if (res.role === "admin_refugio") {
        navigate("/refugio/inicio", { replace: true });
      } else if (res.role === "representante") {
        navigate("/mi-solicitud", { replace: true });
      } else {
        await signOut();
        setAuthError("Este panel es exclusivo para refugios y administradores.");
      }
    } catch {
      setAuthError("Error al iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendConfirmation() {
    if (!unconfirmedEmail) return;
    setResending(true);
    setResentNotice(null);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: unconfirmedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/confirmar-correo`,
        },
      });
      if (error) throw error;
      setResentNotice(`Enviamos un nuevo enlace de confirmación a ${unconfirmedEmail}.`);
    } catch {
      setResentNotice("No se pudo reenviar el enlace en este momento. Intenta de nuevo en unos minutos.");
    } finally {
      setResending(false);
    }
  }

  return (
    <div>
      <p className="eyebrow text-ink/70">Panel web</p>
      <h1 className="mt-3 font-heading text-4xl font-bold tracking-tight sm:text-5xl">
        Iniciar sesión
      </h1>
      <p className="mt-3 text-base leading-7 text-ink/70">
        Escribe tu correo y tu contraseña para entrar a tu panel.
      </p>

      {authError && (
        <div role="alert" className="mt-6 space-y-3 rounded-2xl border-2 border-ink/80 bg-white p-4 font-bold text-ink">
          <p>⚠ {authError}</p>
          {unconfirmedEmail && (
            <button
              type="button"
              disabled={resending}
              onClick={handleResendConfirmation}
              className="rounded-full bg-ink px-4 py-2 text-xs font-extrabold text-background transition hover:bg-ink/85 disabled:opacity-50"
            >
              {resending ? "Reenviando..." : "Reenviar correo de confirmación"}
            </button>
          )}
          {resentNotice && <p className="text-xs font-semibold text-ink/80">{resentNotice}</p>}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-8 space-y-5">
        <div>
          <label htmlFor="email" className="mb-2 block text-sm font-extrabold">
            Correo electrónico
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="nombre@correo.com"
            className={`${inputClass} ${errors.email ? "border-ink" : "border-transparent"}`}
            {...register("email")}
          />
          {errors.email && (
            <p className="mt-2 text-sm font-bold">⚠ {errors.email.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="mb-2 block text-sm font-extrabold">
            Contraseña
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Tu contraseña"
              className={`${inputClass} pr-24 ${errors.password ? "border-ink" : "border-transparent"}`}
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute inset-y-0 right-0 rounded-r-2xl px-5 text-sm font-extrabold text-ink/70 hover:text-ink"
            >
              {showPassword ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          {errors.password && (
            <p className="mt-2 text-sm font-bold">⚠ {errors.password.message}</p>
          )}
        </div>

        <div className="text-right">
          <Link
            to="/olvide-contrasena"
            className="text-sm font-extrabold text-ink underline underline-offset-4 hover:text-ink/70"
          >
            Olvidé mi contraseña
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center rounded-full bg-ink px-6 py-4 font-extrabold text-background transition hover:bg-ink/85 disabled:opacity-50"
        >
          {submitting ? "Entrando..." : "Iniciar sesión"}
        </button>
      </form>

      <p className="mt-8 border-t border-ink/20 pt-6 text-sm leading-6 text-ink/80">
        ¿Aún no tienes tu refugio en PetMatch?{" "}
        <Link to="/registro-refugio" className="font-extrabold text-ink underline underline-offset-4">
          Regístralo aquí
        </Link>.
      </p>
    </div>
  );
}