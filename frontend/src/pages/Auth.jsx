import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Button, Card, Field, Notice, inputCls } from "../components/ui";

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
    <div className="mx-auto max-w-md px-4 py-14">
      <Card>
        <h1 className="text-4xl">{t("auth.loginTitle")}</h1>
        {loc.state?.from && <div className="mt-3"><Notice tone="info">Please log in to continue.</Notice></div>}
        <form className="mt-5 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Field label={t("auth.username")} error={errors.username && "Required"}>
            <input className={inputCls} autoComplete="username" {...register("username", { required: true })} />
          </Field>
          <Field label={t("auth.password")} error={errors.password && "Required"}>
            <input type="password" className={inputCls} autoComplete="current-password" {...register("password", { required: true })} />
          </Field>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? "…" : t("auth.loginTitle")}</Button>
        </form>
        <p className="mt-4 text-sm text-muted">No account? <Link to="/register" className="underline">Register</Link></p>
      </Card>
    </div>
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
    <div className="mx-auto max-w-md px-4 py-14">
      <Card>
        <h1 className="text-4xl">{t("auth.registerTitle")}</h1>
        <form className="mt-5 space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <Field label={t("auth.username")} error={errors.username && "Required"}>
            <input className={inputCls} autoComplete="username" {...register("username", { required: true })} />
          </Field>
          <Field label={t("auth.email")}>
            <input type="email" className={inputCls} autoComplete="email" {...register("email")} />
          </Field>
          <Field label={t("auth.password")} error={errors.password && "At least 8 characters"} hint="At least 8 characters; not a common password.">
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
          <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? "…" : t("auth.registerTitle")}</Button>
        </form>
      </Card>
    </div>
  );
}
