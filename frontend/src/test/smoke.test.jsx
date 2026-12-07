import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import App from "../App";

const monuments = { count: 1, results: [{ id: 1, name: "Test Fort", slug: "test-fort", category: "fort", state: "Maharashtra",
  summary: "A test.", status: "published", is_demo_data: true, primary_image: null, has_published_model: false }] };

function renderAt(path) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<MemoryRouter initialEntries={[path]}><App client={client} /></MemoryRouter>);
}

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.spyOn(api, "get").mockImplementation((url) => {
    if (url.startsWith("/monuments")) return Promise.resolve({ data: monuments });
    if (url === "/auth/me/") return Promise.reject({ response: { status: 401 } });
    return Promise.resolve({ data: { count: 0, results: [] } });
  });
});

describe("smoke", () => {
  it("renders the home page with navigation", async () => {
    renderAt("/");
    expect(await screen.findAllByRole("link", { name: /explore/i })).not.toHaveLength(0);
  });

  it("lists monuments from the API on Explore, with the demo label", async () => {
    renderAt("/explore");
    expect(await screen.findByText("Test Fort")).toBeInTheDocument();
    expect(screen.getAllByText(/demonstration data/i).length).toBeGreaterThan(0);
  });

  it("redirects a signed-out visitor from a protected route to login", async () => {
    renderAt("/dashboard");
    expect(await screen.findByRole("button", { name: /sign in|log in|login/i })).toBeInTheDocument();
  });

  it("shows a clear error on failed login", async () => {
    vi.spyOn(api, "post").mockRejectedValue({ response: { status: 401, data: { detail: "No active account found with the given credentials" } } });
    renderAt("/login");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/username/i), "x");
    await user.type(screen.getByLabelText(/password/i), "y");
    await user.click(screen.getByRole("button", { name: /sign in|log in|login/i }));
    expect(await screen.findByText(/incorrect username or password/i)).toBeInTheDocument();
  });

  it("shows a 404 page for unknown routes", async () => {
    renderAt("/no-such-page");
    expect(await screen.findByText(/404|not found/i)).toBeInTheDocument();
  });
});
