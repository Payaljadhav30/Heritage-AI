import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Route, Routes } from "react-router-dom";
import { AuthProvider, RequireRole } from "./auth/AuthContext";
import Layout from "./components/Layout";
import { ToastProvider } from "./components/ui";
import Home from "./pages/Home";
import Explore from "./pages/Explore";
import MonumentDetail from "./pages/MonumentDetail";
import { Login, Register } from "./pages/Auth";
import About from "./pages/About";
import NotFound from "./pages/NotFound";

const Viewer = lazy(() => import("./pages/Viewer"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Contribute = lazy(() => import("./pages/Contribute"));
const AdminRoutes = lazy(() => import("./admin/AdminRoutes"));

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } },
});

const Loading = () => <div className="p-10 text-center text-muted" role="status">Loading…</div>;

export default function App({ client = queryClient }) {
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="explore" element={<Explore />} />
                <Route path="monuments/:slug" element={<MonumentDetail />} />
                <Route path="viewer/:modelId" element={<Viewer />} />
                <Route path="login" element={<Login />} />
                <Route path="register" element={<Register />} />
                <Route path="about" element={<About />} />
                <Route path="dashboard" element={<RequireRole allow={["student", "teacher", "admin"]}><Dashboard /></RequireRole>} />
                <Route path="contribute" element={<RequireRole allow={["student", "teacher", "contributor", "admin"]}><Contribute /></RequireRole>} />
                <Route path="admin/*" element={<RequireRole allow={["admin"]}><AdminRoutes /></RequireRole>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
