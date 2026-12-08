import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import FlowerOrderPage from "./FlowerOrderPage";
import type { FlowerOrder } from "../types";

// Datumi so izračunani relativno na današnji dan (new Date()), nikoli fiksni.
// Izračun je namenoma neodvisen od src/utils/flowerOrderDate.ts.
function todayInLjubljana(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Ljubljana",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function toParts(date: string): [number, number, number] {
  const [year, month, day] = date.split("-").map(Number);
  return [year, month, day];
}

function addDays(date: string, days: number): string {
  const [year, month, day] = toParts(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// Isti dan naslednjega meseca, oziroma zadnji dan naslednjega meseca
function sameDayNextMonth(date: string): string {
  const [year, month, day] = toParts(date);
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

function formatSlovenian(date: string): string {
  const [year, month, day] = toParts(date);
  return `${day}. ${month}. ${year}`;
}

const today = todayInLjubljana();
const maxDate = sameDayNextMonth(today);
const validDate = addDays(today, 3);

const existingOrder: FlowerOrder = {
  id: "order-1",
  type: "ARRANGEMENT",
  size: "LARGE",
  quantity: 3,
  fulfillmentMethod: "DELIVERY",
  requestedDate: `${addDays(today, 5)}T00:00:00.000Z`,
  note: null,
  status: "APPROVED",
  decisionReason: null,
  decidedAt: null,
  createdAt: new Date().toISOString(),
};

type MockResponse = { ok: boolean; body: unknown };

const fetchMock = vi.fn();

function mockFetch(getResponse: MockResponse, postResponse?: MockResponse) {
  fetchMock.mockImplementation((_url: string, options?: RequestInit) => {
    const response = options?.method === "POST" ? postResponse : getResponse;
    if (!response) {
      return Promise.reject(new Error("Nepričakovan klic"));
    }
    return Promise.resolve({
      ok: response.ok,
      json: () => Promise.resolve(response.body),
    });
  });
}

function postCalls() {
  return fetchMock.mock.calls.filter(([, options]) => options?.method === "POST");
}

function fillForm(overrides: Partial<Record<string, string>> = {}) {
  const values = {
    type: "BOUQUET",
    size: "MEDIUM",
    quantity: "2",
    fulfillmentMethod: "PICKUP",
    requestedDate: validDate,
    note: "Bele vrtnice",
    ...overrides,
  };

  fireEvent.change(screen.getByLabelText("Vrsta izdelka"), { target: { value: values.type } });
  fireEvent.change(screen.getByLabelText("Velikost"), { target: { value: values.size } });
  fireEvent.change(screen.getByLabelText("Količina"), { target: { value: values.quantity } });
  fireEvent.change(screen.getByLabelText("Način izvedbe"), {
    target: { value: values.fulfillmentMethod },
  });
  fireEvent.change(screen.getByLabelText("Želeni datum"), {
    target: { value: values.requestedDate },
  });
  fireEvent.change(screen.getByLabelText("Opomba (neobvezno)"), { target: { value: values.note } });
}

function submitForm() {
  fireEvent.click(screen.getByRole("button", { name: "Oddaj naročilo" }));
}

async function renderPage() {
  render(<FlowerOrderPage />);
  // Počakamo, da se seznam naročil naloži
  await waitFor(() => {
    expect(screen.queryByText("Nalaganje naročil ...")).toBeNull();
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("FlowerOrderPage", () => {
  it("ob nalaganju pridobi naročila s sejo in jih prikaže", async () => {
    mockFetch({ ok: true, body: { orders: [existingOrder] } });

    await renderPage();

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/flower-orders$/),
      expect.objectContaining({ credentials: "include" })
    );

    const list = screen.getByRole("region", { name: "Moja naročila" });
    expect(within(list).getByText("Aranžma · 3×")).toBeTruthy();
    expect(within(list).getByText(formatSlovenian(addDays(today, 5)))).toBeTruthy();
    expect(within(list).getByText("Potrjeno")).toBeTruthy();
  });

  it("pri zavrnjenem naročilu prikaže razlog, pri drugih pa ne", async () => {
    mockFetch({
      ok: true,
      body: {
        orders: [
          {
            ...existingOrder,
            id: "order-rejected",
            type: "BOUQUET",
            status: "REJECTED",
            decisionReason: "Na želeni datum nimamo prostih kapacitet.",
            decidedAt: new Date().toISOString(),
          },
          {
            ...existingOrder,
            id: "order-rejected-no-reason",
            quantity: 7,
            status: "REJECTED",
            decisionReason: null,
            decidedAt: new Date().toISOString(),
          },
          { ...existingOrder, decidedAt: new Date().toISOString() },
        ],
      },
    });

    await renderPage();

    const list = screen.getByRole("region", { name: "Moja naročila" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);

    expect(within(items[0]!).getByText("Zavrnjeno")).toBeTruthy();
    expect(
      within(items[0]!).getByText("Razlog: Na želeni datum nimamo prostih kapacitet.")
    ).toBeTruthy();

    expect(within(items[1]!).getByText("Zavrnjeno")).toBeTruthy();
    expect(within(items[1]!).queryByText(/Razlog:/)).toBeNull();

    expect(within(items[2]!).getByText("Potrjeno")).toBeTruthy();
    expect(within(items[2]!).queryByText(/Razlog:/)).toBeNull();
  });

  it("prikaže sporočilo, ko stranka nima naročil", async () => {
    mockFetch({ ok: true, body: { orders: [] } });

    await renderPage();

    expect(screen.getByText("Še nimaš oddanih naročil.")).toBeTruthy();
  });

  it("omeji datum, količino in dolžino opombe z atributi", async () => {
    mockFetch({ ok: true, body: { orders: [] } });

    await renderPage();

    const dateInput = screen.getByLabelText("Želeni datum");
    expect(dateInput.getAttribute("min")).toBe(today);
    expect(dateInput.getAttribute("max")).toBe(maxDate);

    const quantityInput = screen.getByLabelText("Količina");
    expect(quantityInput.getAttribute("min")).toBe("1");
    expect(quantityInput.getAttribute("max")).toBe("50");
    expect(quantityInput.getAttribute("step")).toBe("1");

    expect(screen.getByLabelText("Opomba (neobvezno)").getAttribute("maxLength")).toBe("500");
  });

  it("odda veljavno naročilo in prikaže povzetek", async () => {
    const createdOrder: FlowerOrder = {
      id: "order-new",
      type: "BOUQUET",
      size: "MEDIUM",
      quantity: 2,
      fulfillmentMethod: "PICKUP",
      requestedDate: `${validDate}T00:00:00.000Z`,
      note: "Bele vrtnice",
      status: "PENDING",
      decisionReason: null,
      decidedAt: null,
      createdAt: new Date().toISOString(),
    };
    mockFetch(
      { ok: true, body: { orders: [] } },
      { ok: true, body: { message: "Naročilo je bilo uspešno oddano.", order: createdOrder } }
    );

    await renderPage();
    fillForm();
    submitForm();

    const summary = await screen.findByRole("region", { name: "Naročilo je oddano" });

    expect(postCalls()).toHaveLength(1);
    const [url, options] = postCalls()[0];
    expect(url).toMatch(/\/api\/flower-orders$/);
    expect(options.credentials).toBe("include");
    expect(JSON.parse(options.body)).toEqual({
      type: "BOUQUET",
      size: "MEDIUM",
      quantity: 2,
      fulfillmentMethod: "PICKUP",
      requestedDate: validDate,
      note: "Bele vrtnice",
    });

    expect(within(summary).getByText("Šopek")).toBeTruthy();
    expect(within(summary).getByText("Srednja")).toBeTruthy();
    expect(within(summary).getByText("2")).toBeTruthy();
    expect(within(summary).getByText("Prevzem")).toBeTruthy();
    expect(within(summary).getByText(formatSlovenian(validDate))).toBeTruthy();
    expect(within(summary).getByText("Bele vrtnice")).toBeTruthy();
    expect(within(summary).getByText("V obdelavi")).toBeTruthy();

    // Novo naročilo je tudi v seznamu, obrazec pa je ponastavljen
    const list = screen.getByRole("region", { name: "Moja naročila" });
    expect(within(list).getByText("Šopek · 2×")).toBeTruthy();
    expect((screen.getByLabelText("Vrsta izdelka") as HTMLSelectElement).value).toBe("");
  });

  it.each(["0", "51", "1.5"])("pri količini %s prikaže napako in ne odda naročila", async (quantity) => {
    mockFetch({ ok: true, body: { orders: [] } });

    await renderPage();
    fillForm({ quantity });
    submitForm();

    expect(screen.getByRole("alert").textContent).toBe("Količina mora biti celo število od 1 do 50.");
    expect(postCalls()).toHaveLength(0);
  });

  it.each([
    ["včerajšnji datum", addDays(today, -1)],
    ["dan po zgornji meji", addDays(maxDate, 1)],
  ])("pri datumu izven obdobja (%s) prikaže napako in ne odda naročila", async (_label, requestedDate) => {
    mockFetch({ ok: true, body: { orders: [] } });

    await renderPage();
    fillForm({ requestedDate });
    submitForm();

    expect(screen.getByRole("alert").textContent).toBe(
      "Želeni datum mora biti med danes in istim dnem naslednjega meseca."
    );
    expect(postCalls()).toHaveLength(0);
  });

  it("brez izbrane vrste izdelka prikaže napako in ne odda naročila", async () => {
    mockFetch({ ok: true, body: { orders: [] } });

    await renderPage();
    fillForm({ type: "" });
    submitForm();

    expect(screen.getByRole("alert").textContent).toBe("Izberi vrsto izdelka (šopek ali aranžma).");
    expect(postCalls()).toHaveLength(0);
  });

  it("pri dostavi prikaže namig za naslov, pri prevzemu ne", async () => {
    mockFetch({ ok: true, body: { orders: [] } });
    const hint = /v opombo vpiši naslov dostave/i;

    await renderPage();
    const fulfillment = screen.getByLabelText("Način izvedbe");

    expect(screen.queryByText(hint)).toBeNull();

    fireEvent.change(fulfillment, { target: { value: "DELIVERY" } });
    expect(screen.getByText(hint)).toBeTruthy();

    fireEvent.change(fulfillment, { target: { value: "PICKUP" } });
    expect(screen.queryByText(hint)).toBeNull();
  });

  it("prikaže sporočilo strežnika, ko oddaja ne uspe", async () => {
    mockFetch(
      { ok: true, body: { orders: [] } },
      { ok: false, body: { message: "Vnesi veljaven želeni datum." } }
    );

    await renderPage();
    fillForm();
    submitForm();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Vnesi veljaven želeni datum.");
    expect(screen.queryByRole("region", { name: "Naročilo je oddano" })).toBeNull();
  });

  it("ne omenja spletnega plačila", async () => {
    mockFetch({ ok: true, body: { orders: [existingOrder] } });

    await renderPage();

    expect(screen.queryByText(/plačil/i)).toBeNull();
    expect(document.body.textContent).not.toMatch(/plačil|plačaj/i);
  });
});
