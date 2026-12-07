// TEMPORARY — delete with the rest of src/demo/gopinath.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import App from "../../App";

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(api, "get").mockImplementation((url) =>
    url === "/auth/me/" ? Promise.reject({ response: { status: 401 } }) : Promise.resolve({ data: { count: 0, results: [] } }));
});

const renderAt = (path) => render(<MemoryRouter initialEntries={[path]}><App client={new QueryClient({ defaultOptions: { queries: { retry: false } } })} /></MemoryRouter>);

describe("Gopinath demo", () => {
  it("shows the card on the homepage and opens the demo page without login", async () => {
    renderAt("/");
    await userEvent.click(await screen.findByTestId("gopinath-demo-card"));
    expect(await screen.findByRole("heading", { level: 1, name: "Gopinath Temple" })).toBeInTheDocument();
    expect(screen.getByTitle(/Project Tirtha 3D model/)).toHaveAttribute("src", expect.stringContaining("smlab.niser.ac.in/project/tirtha/embed/"));
    expect(screen.getByTestId("gopinath-credit")).toHaveTextContent("3D model: Project Tirtha (CC BY-NC-SA 4.0)");
  });
});
