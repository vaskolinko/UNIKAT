import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import Dashboard from "./Dashboard";
import type { User, UserRole } from "../types";

const user: User = {
  id: "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b",
  firstName: "Ana",
  lastName: "Novak",
  email: "ana@example.com",
  role: "CUSTOMER",
};

afterEach(() => {
  cleanup();
});

describe("Dashboard", () => {
  it("ne prikaže ničesar, če uporabnik ni prijavljen", () => {
    const { container } = render(
      <Dashboard currentUser={null} onLogout={() => {}} />
    );

    expect(container.innerHTML).toBe("");
  });

  it("prikaže ime prijavljenega uporabnika", () => {
    render(<Dashboard currentUser={user} onLogout={() => {}} />);

    expect(screen.getAllByText(/Ana/).length).toBeGreaterThan(0);
  });

  it("ob kliku na Odjava pokliče onLogout", () => {
    const onLogout = vi.fn();
    render(<Dashboard currentUser={user} onLogout={onLogout} />);

    fireEvent.click(screen.getByText("Odjava"));

    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("prikaže povezave do glavnih strani", () => {
    render(<Dashboard currentUser={user} onLogout={() => {}} />);

    expect(screen.getAllByText("Galerija").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Skupnost").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Naroči termin").length).toBeGreaterThan(0);
  });

  it("lastnici prikaže povezavo do upravljanja naročil", () => {
    render(<Dashboard currentUser={{ ...user, role: "OWNER" }} onLogout={() => {}} />);

    const link = screen.getByRole("link", { name: /Upravljanje naročil/ });
    expect(link.getAttribute("href")).toBe("/owner/flower-orders");
  });

  it.each<UserRole>(["CUSTOMER", "ADMIN"])(
    "vlogi %s povezave do upravljanja naročil ne prikaže",
    (role) => {
      render(<Dashboard currentUser={{ ...user, role }} onLogout={() => {}} />);

      expect(screen.queryByText("Upravljanje naročil")).toBeNull();
    }
  );
});
