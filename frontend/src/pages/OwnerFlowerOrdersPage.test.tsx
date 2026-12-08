import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import OwnerFlowerOrdersPage from "./OwnerFlowerOrdersPage";
import type { OwnerFlowerOrder } from "../types";

const DAY_MS = 86400000;

// Datumi so izračunani relativno na današnji dan (new Date()), nikoli fiksni
function isoDateInDays(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);
}

function formatSlovenian(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day}. ${month}. ${year}`;
}

const requestedDate = isoDateInDays(5);

function makeOrder(overrides: Partial<OwnerFlowerOrder> = {}): OwnerFlowerOrder {
  return {
    id: "order-1",
    type: "BOUQUET",
    size: "MEDIUM",
    quantity: 2,
    fulfillmentMethod: "DELIVERY",
    requestedDate: `${requestedDate}T00:00:00.000Z`,
    note: "Bele vrtnice. Dostava: Slovenska cesta 1, Ljubljana",
    status: "PENDING",
    decisionReason: null,
    decidedAt: null,
    createdAt: new Date(Date.now() - DAY_MS).toISOString(),
    user: { firstName: "Ana", lastName: "Novak" },
    ...overrides,
  };
}

type MockResponse = { ok: boolean; status?: number; body: unknown };

const fetchMock = vi.fn();

// getResponses se uporabijo po vrsti za zaporedne GET klice, zadnji se ponavlja
function mockFetch(getResponses: MockResponse[], patchResponse?: MockResponse) {
  let getIndex = 0;

  fetchMock.mockImplementation((_url: string, options?: RequestInit) => {
    let response: MockResponse | undefined;

    if (options?.method === "PATCH") {
      response = patchResponse;
    } else {
      response = getResponses[Math.min(getIndex, getResponses.length - 1)];
      getIndex += 1;
    }

    if (!response) {
      return Promise.reject(new Error("Nepričakovan klic"));
    }

    return Promise.resolve({
      ok: response.ok,
      status: response.status ?? (response.ok ? 200 : 400),
      json: () => Promise.resolve(response.body),
    });
  });
}

function getCalls() {
  return fetchMock.mock.calls.filter(([, options]) => options?.method !== "PATCH");
}

function patchCalls() {
  return fetchMock.mock.calls.filter(([, options]) => options?.method === "PATCH");
}

async function waitForLoaded() {
  await waitFor(() => {
    expect(screen.queryByText("Nalaganje naročil ...")).toBeNull();
  });
}

async function renderPage() {
  render(<OwnerFlowerOrdersPage />);
  await waitForLoaded();
}

function orderItem(name = "Ana Novak") {
  return screen.getByRole("listitem", { name: `Naročilo: ${name}` });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("OwnerFlowerOrdersPage", () => {
  it("ob nalaganju pridobi vsa naročila s sejo in prikaže podatke iz zahteve 3", async () => {
    mockFetch([{ ok: true, body: { orders: [makeOrder()] } }]);

    await renderPage();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/owner\/flower-orders$/),
      expect.objectContaining({ credentials: "include" })
    );

    const item = orderItem();
    expect(within(item).getByText("Ana Novak")).toBeTruthy();
    expect(within(item).getByText("Šopek")).toBeTruthy();
    expect(within(item).getByText("Srednja")).toBeTruthy();
    expect(within(item).getByText("2")).toBeTruthy();
    expect(within(item).getByText(formatSlovenian(requestedDate))).toBeTruthy();
    expect(within(item).getByText("Dostava")).toBeTruthy();
    expect(
      within(item).getByText("Bele vrtnice. Dostava: Slovenska cesta 1, Ljubljana")
    ).toBeTruthy();
    expect(within(item).getByText("V obdelavi")).toBeTruthy();
  });

  it("prikaže 'Brez opombe', ko stranka opombe ni vpisala", async () => {
    mockFetch([{ ok: true, body: { orders: [makeOrder({ note: null })] } }]);

    await renderPage();

    expect(within(orderItem()).getByText("Brez opombe")).toBeTruthy();
  });

  it("prikaže sporočilo, ko ni naročil", async () => {
    mockFetch([{ ok: true, body: { orders: [] } }]);

    await renderPage();

    expect(screen.getByText("Ni naročil s tem statusom.")).toBeTruthy();
  });

  it("filter po statusu pokliče API s parametrom, 'Vsa' pa brez njega", async () => {
    mockFetch([{ ok: true, body: { orders: [] } }]);
    await renderPage();

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "PENDING" } });
    await waitFor(() => expect(getCalls()).toHaveLength(2));
    expect(getCalls()[1]![0]).toMatch(/\/api\/owner\/flower-orders\?status=PENDING$/);

    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "" } });
    await waitFor(() => expect(getCalls()).toHaveLength(3));
    expect(getCalls()[2]![0]).toMatch(/\/api\/owner\/flower-orders$/);
  });

  it("gumba Potrdi in Zavrni prikaže samo pri naročilih v obdelavi", async () => {
    mockFetch([
      {
        ok: true,
        body: {
          orders: [
            makeOrder(),
            makeOrder({
              id: "order-2",
              status: "APPROVED",
              decidedAt: new Date().toISOString(),
              user: { firstName: "Eva", lastName: "Kranjc" },
            }),
          ],
        },
      },
    ]);

    await renderPage();

    expect(within(orderItem()).getByRole("button", { name: "Potrdi" })).toBeTruthy();
    expect(within(orderItem()).getByRole("button", { name: "Zavrni" })).toBeTruthy();

    const decided = orderItem("Eva Kranjc");
    expect(within(decided).queryByRole("button", { name: "Potrdi" })).toBeNull();
    expect(within(decided).queryByRole("button", { name: "Zavrni" })).toBeNull();
    expect(within(decided).getByText("Odločeno")).toBeTruthy();
  });

  it("Potrdi pošlje odločitev APPROVED in prikaže nov status", async () => {
    mockFetch([{ ok: true, body: { orders: [makeOrder()] } }], {
      ok: true,
      body: {
        message: "Naročilo je potrjeno.",
        order: makeOrder({ status: "APPROVED", decidedAt: new Date().toISOString() }),
      },
    });
    await renderPage();

    fireEvent.click(within(orderItem()).getByRole("button", { name: "Potrdi" }));

    await waitFor(() => {
      expect(within(orderItem()).getByText("Potrjeno")).toBeTruthy();
    });

    expect(patchCalls()).toHaveLength(1);
    const [url, options] = patchCalls()[0]!;
    expect(url).toMatch(/\/api\/owner\/flower-orders\/order-1\/decision$/);
    expect(options).toMatchObject({ method: "PATCH", credentials: "include" });
    expect(JSON.parse(options.body)).toEqual({ decision: "APPROVED" });
    expect(within(orderItem()).queryByRole("button", { name: "Potrdi" })).toBeNull();
  });

  it("Zavrni z razlogom pošlje odločitev REJECTED in prikaže razlog", async () => {
    const reason = "Na želeni datum nimamo prostih kapacitet.";
    mockFetch([{ ok: true, body: { orders: [makeOrder()] } }], {
      ok: true,
      body: {
        message: "Naročilo je zavrnjeno.",
        order: makeOrder({
          status: "REJECTED",
          decisionReason: reason,
          decidedAt: new Date().toISOString(),
        }),
      },
    });
    await renderPage();

    fireEvent.click(within(orderItem()).getByRole("button", { name: "Zavrni" }));
    const reasonInput = within(orderItem()).getByLabelText("Razlog zavrnitve (neobvezno)");
    expect(reasonInput.getAttribute("maxLength")).toBe("500");
    fireEvent.change(reasonInput, { target: { value: `  ${reason}  ` } });
    fireEvent.click(within(orderItem()).getByRole("button", { name: "Potrdi zavrnitev" }));

    await waitFor(() => {
      expect(within(orderItem()).getByText("Zavrnjeno")).toBeTruthy();
    });

    const [, options] = patchCalls()[0]!;
    expect(JSON.parse(options.body)).toEqual({ decision: "REJECTED", reason });
    expect(within(orderItem()).getByText(reason)).toBeTruthy();
    expect(within(orderItem()).queryByLabelText("Razlog zavrnitve (neobvezno)")).toBeNull();
  });

  it("Zavrni brez razloga pošlje razlog null", async () => {
    mockFetch([{ ok: true, body: { orders: [makeOrder()] } }], {
      ok: true,
      body: {
        message: "Naročilo je zavrnjeno.",
        order: makeOrder({ status: "REJECTED", decidedAt: new Date().toISOString() }),
      },
    });
    await renderPage();

    fireEvent.click(within(orderItem()).getByRole("button", { name: "Zavrni" }));
    fireEvent.click(within(orderItem()).getByRole("button", { name: "Potrdi zavrnitev" }));

    await waitFor(() => expect(patchCalls()).toHaveLength(1));
    const [, options] = patchCalls()[0]!;
    expect(JSON.parse(options.body)).toEqual({ decision: "REJECTED", reason: null });
  });

  it("Prekliči skrije polje za razlog brez klica API-ja", async () => {
    mockFetch([{ ok: true, body: { orders: [makeOrder()] } }]);
    await renderPage();

    fireEvent.click(within(orderItem()).getByRole("button", { name: "Zavrni" }));
    expect(within(orderItem()).getByLabelText("Razlog zavrnitve (neobvezno)")).toBeTruthy();

    fireEvent.click(within(orderItem()).getByRole("button", { name: "Prekliči" }));

    expect(within(orderItem()).queryByLabelText("Razlog zavrnitve (neobvezno)")).toBeNull();
    expect(within(orderItem()).getByRole("button", { name: "Potrdi" })).toBeTruthy();
    expect(patchCalls()).toHaveLength(0);
  });

  it("ob odgovoru 409 prikaže sporočilo strežnika in ponovno naloži seznam", async () => {
    const conflictMessage = "O naročilu je že bilo odločeno. Odločitve ni mogoče spremeniti.";
    mockFetch(
      [
        { ok: true, body: { orders: [makeOrder()] } },
        {
          ok: true,
          body: {
            orders: [makeOrder({ status: "APPROVED", decidedAt: new Date().toISOString() })],
          },
        },
      ],
      { ok: false, status: 409, body: { message: conflictMessage } }
    );
    await renderPage();

    fireEvent.click(within(orderItem()).getByRole("button", { name: "Potrdi" }));

    await waitFor(() => expect(getCalls()).toHaveLength(2));
    await waitForLoaded();

    expect(screen.getByRole("alert").textContent).toBe(conflictMessage);
    expect(within(orderItem()).getByText("Potrjeno")).toBeTruthy();
    expect(within(orderItem()).queryByRole("button", { name: "Potrdi" })).toBeNull();
  });

  it("ob drugi napaki strežnika prikaže sporočilo ob naročilu", async () => {
    mockFetch([{ ok: true, body: { orders: [makeOrder()] } }], {
      ok: false,
      status: 400,
      body: { message: "Odločitev mora biti potrditev ali zavrnitev." },
    });
    await renderPage();

    fireEvent.click(within(orderItem()).getByRole("button", { name: "Potrdi" }));

    await waitFor(() => {
      expect(within(orderItem()).getByRole("alert").textContent).toBe(
        "Odločitev mora biti potrditev ali zavrnitev."
      );
    });
    expect(getCalls()).toHaveLength(1);
  });

  it("ob odgovoru 403 prikaže, da uporabnik nima pravic", async () => {
    mockFetch([{ ok: false, status: 403, body: { message: "Za to dejanje nimaš pravic." } }]);

    await renderPage();

    expect(screen.getByRole("alert").textContent).toBe("Za to stran nimaš pravic.");
    expect(screen.queryByRole("listitem")).toBeNull();
  });
});
