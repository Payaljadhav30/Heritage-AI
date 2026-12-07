import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api, tokens } from "../api/client";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokens.access));

  const loadMe = useCallback(async () => {
    if (!tokens.access) { setUser(null); setLoading(false); return; }
    try {
      const { data } = await api.get("/auth/me/");
      setUser(data);
    } catch {
      tokens.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
    const onLogout = () => setUser(null);
    window.addEventListener("hai:logout", onLogout);
    return () => window.removeEventListener("hai:logout", onLogout);
  }, [loadMe]);

  const login = useCallback(async (username, password) => {
    const { data } = await api.post("/auth/token/", { username, password });
    tokens.set(data.access, data.refresh);
    setLoading(true);
    await loadMe();
  }, [loadMe]);

  const logout = useCallback(() => { tokens.clear(); setUser(null); }, []);

  const value = useMemo(() => {
    const role = user?.role || null;
    return {
      user, role, loading, login, logout, reload: loadMe,
      isAdmin: role === "admin",
      isLearner: ["student", "teacher", "admin"].includes(role),
      isResearcher: ["researcher", "admin"].includes(role),
      canContribute: ["student", "teacher", "contributor", "admin"].includes(role),
    };
  }, [user, loading, login, logout, loadMe]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export function RequireRole({ allow, children }) {
  const { role, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="p-10 text-center text-muted" role="status">Checking your session…</div>;
  if (!role) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (allow && !allow.includes(role)) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-3xl">Not permitted</h1>
        <p className="mt-3 text-muted">Your role ({role}) cannot open this page.</p>
      </div>
    );
  }
  return children;
}
