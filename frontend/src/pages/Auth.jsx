import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { BookOpenCheck, Box, Camera } from "lucide-react";
import { Button, Field, Notice, inputCls } from "../components/ui";

function AuthShell({ title, children, footer }) {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 md:grid-cols-2 md:py-16">
      <aside className="hidden flex-col justify-between rounded-3xl bg-panel p-10 text-on-panel md:flex">
        <div>
          <h2 className="text-4xl leading-tight text-on-panel">Learn India's monuments, one element at a time.</h2>
          <ul className="mt-8 space-y-5 text-on-panel/80">
            {[[Box, "Explore photo-based 3D models"], [BookOpenCheck, "Read source-backed, verified history"], [Camera, "Contribute your own photographs"]].map(([Icon, text]) => (
              <li key={text} className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-on-panel/10 text-accent-soft"><Icon size={18} aria-hidden="true" /></span>{text}
              </li>
            ))}
          </ul>
        </div>
        <div className="lattice mt-10 h-24 rounded-2xl opacity-20" aria-hidden="true" />
      </aside>
      <div className="flex flex-col justify-center md:px-8">
        <h1 className="text-4xl md:text-5xl">{title}</h1>
        {children}
        {footer && <p className="mt-6 text-sm text-muted">{footer}</p>}
      </div>
    </div>
  );
}

export function Login() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm();
  const onSubmit = async (v) => {
    setError("");
    try {
      await login(v.username, v.password);
      nav(loc.state?.from || "/", { replace: true });
    } catch (e) {
      setError(e?.response?.status === 401 ? "Incorrect username or password." : errorMessage(e));
    }
  };
  return (
    <AuthShell title={t("auth.loginTitle")}
      footer={<>No account? <Link to="/register" className="font-medium text-gold-dark hover:underline">Create one</Link></>}>
        {loc.state?.from && <div className="mt-3"><Notice tone="info">Please log in to continue.</Notice></div>}
        <form className="mt-8 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Field label={t("auth.username")} error={errors.username && "Required"}>
            <input className={inputCls} autoComplete="username" {...register("username", { required: true })} />
          </Field>
          <Field label={t("auth.password")} error={errors.password && "Required"}>
            <input type="password" className={inputCls} autoComplete="current-password" {...register("password", { required: true })} />
          </Field>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" variant="gold" className="w-full py-3" disabled={isSubmitting}>{isSubmitting ? "Logging in" : t("auth.loginTitle")}</Button>
        </form>
    </AuthShell>
  );
}

export function Register() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const nav = useNavigate();
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ defaultValues: { role: "student" } });
  const onSubmit = async (v) => {
    setError("");
    try {
      await api.post("/auth/register/", v);
      await login(v.username, v.password);
      nav("/", { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <AuthShell title={t("auth.registerTitle")}
      footer={<>Already have an account? <Link to="/login" className="font-medium text-gold-dark hover:underline">Log in</Link></>}>
        <form className="mt-8 space-y-5" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Field label={t("auth.username")} error={errors.username && "Required"}>
            <input className={inputCls} autoComplete="username" {...register("username", { required: true })} />
          </Field>
          <Field label={t("auth.email")}>
            <input type="email" className={inputCls} autoComplete="email" {...register("email")} />
          </Field>
          <Field label={t("auth.password")} error={errors.password && "At least 8 characters"} hint="At least 8 characters, not a common password.">
            <input type="password" className={inputCls} autoComplete="new-password" {...register("password", { required: true, minLength: 8 })} />
          </Field>
          <Field label={t("auth.role")}>
            <select className={inputCls} {...register("role")}>
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
              <option value="researcher">Researcher</option>
              <option value="contributor">Photo contributor</option>
            </select>
          </Field>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" variant="gold" className="w-full py-3" disabled={isSubmitting}>{isSubmitting ? "Creating account" : t("auth.registerTitle")}</Button>
        </form>
    </AuthShell>
  );
}
