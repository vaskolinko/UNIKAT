import { useEffect, useState } from "react";
import "../App.css";
import { API_URL } from "../config";
import type {
  FlowerOrder,
  FlowerOrderInput,
  FlowerOrderSize,
  FlowerOrderType,
  FulfillmentMethod,
  OrderStatus,
} from "../types";
import { formatDate, getMaxRequestedDate, getToday } from "../utils/flowerOrderDate";

const MIN_QUANTITY = 1;
const MAX_QUANTITY = 50;
const MAX_NOTE_LENGTH = 500;

const TYPE_LABELS: Record<FlowerOrderType, string> = {
  BOUQUET: "Šopek",
  ARRANGEMENT: "Aranžma",
};

const SIZE_LABELS: Record<FlowerOrderSize, string> = {
  SMALL: "Majhna",
  MEDIUM: "Srednja",
  LARGE: "Velika",
};

const FULFILLMENT_LABELS: Record<FulfillmentMethod, string> = {
  PICKUP: "Prevzem",
  DELIVERY: "Dostava",
};

const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: "V obdelavi",
  APPROVED: "Potrjeno",
  REJECTED: "Zavrnjeno",
};

const DELIVERY_HINT = "Pri dostavi v opombo vpiši naslov dostave (ulica, hišna številka, kraj).";

type FormValues = {
  type: FlowerOrderType | "";
  size: FlowerOrderSize | "";
  quantity: string;
  fulfillmentMethod: FulfillmentMethod | "";
  requestedDate: string;
  note: string;
};

const EMPTY_FORM: FormValues = {
  type: "",
  size: "",
  quantity: "1",
  fulfillmentMethod: "",
  requestedDate: "",
  note: "",
};

type ValidationResult = { ok: true; data: FlowerOrderInput } | { ok: false; message: string };

// Enaka pravila kot na strežniku. Služi samo udobju, odloča strežnik.
function validateForm(values: FormValues, today: string, maxDate: string): ValidationResult {
  if (values.type === "") {
    return { ok: false, message: "Izberi vrsto izdelka (šopek ali aranžma)." };
  }

  if (values.size === "") {
    return { ok: false, message: "Izberi velikost (majhna, srednja ali velika)." };
  }

  const quantity = Number(values.quantity);

  if (
    values.quantity.trim() === "" ||
    !Number.isInteger(quantity) ||
    quantity < MIN_QUANTITY ||
    quantity > MAX_QUANTITY
  ) {
    return {
      ok: false,
      message: `Količina mora biti celo število od ${MIN_QUANTITY} do ${MAX_QUANTITY}.`,
    };
  }

  if (values.fulfillmentMethod === "") {
    return { ok: false, message: "Izberi način izvedbe (prevzem ali dostava)." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.requestedDate)) {
    return { ok: false, message: "Vnesi veljaven želeni datum." };
  }

  if (values.requestedDate < today || values.requestedDate > maxDate) {
    return {
      ok: false,
      message: "Želeni datum mora biti med danes in istim dnem naslednjega meseca.",
    };
  }

  const note = values.note.trim();

  if (note.length > MAX_NOTE_LENGTH) {
    return {
      ok: false,
      message: `Opomba mora biti besedilo z največ ${MAX_NOTE_LENGTH} znaki.`,
    };
  }

  return {
    ok: true,
    data: {
      type: values.type,
      size: values.size,
      quantity,
      fulfillmentMethod: values.fulfillmentMethod,
      requestedDate: values.requestedDate,
      note: note === "" ? null : note,
    },
  };
}

function FlowerOrderPage() {
  const [today] = useState(() => getToday());
  const maxDate = getMaxRequestedDate(today);

  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<FlowerOrder | null>(null);

  const [orders, setOrders] = useState<FlowerOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  useEffect(() => {
    const loadOrders = async () => {
      try {
        const response = await fetch(`${API_URL}/api/flower-orders`, {
          credentials: "include",
        });
        const data = await response.json();

        if (!response.ok) {
          setOrdersError(data.message || "Naročil ni bilo mogoče naložiti.");
          return;
        }

        setOrders(data.orders);
      } catch {
        setOrdersError("Povezava s strežnikom ni uspela.");
      } finally {
        setOrdersLoading(false);
      }
    };

    loadOrders();
  }, []);

  const updateField = <K extends keyof FormValues>(field: K, value: FormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    const validation = validateForm(values, today, maxDate);

    if (!validation.ok) {
      setFormError(validation.message);
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`${API_URL}/api/flower-orders`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(validation.data),
      });
      const data = await response.json();

      if (!response.ok) {
        setFormError(data.message || "Oddaja naročila ni uspela.");
        return;
      }

      const order: FlowerOrder = data.order;
      setSubmittedOrder(order);
      setOrders((current) => [order, ...current]);
      setValues(EMPTY_FORM);
    } catch {
      setFormError("Povezava s strežnikom ni uspela.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <a href="/dashboard" className="home-logo">
          UNIKAT<span>.</span>
        </a>

        <nav className="dashboard-navigation">
          <a href="/dashboard">Domov</a>
          <a href="/booking">Naroči termin</a>
          <a href="/gallery">Galerija</a>
          <a href="/community">Skupnost</a>
        </nav>
      </header>

      <section className="dashboard-content">
        <p className="home-overline">CVETLIČNI ARANŽMAJI IN ŠOPKI</p>
        <h2>Naroči šopek ali aranžma</h2>

        <div className="flower-order-layout">
          <section className="flower-order-card" aria-labelledby="order-form-title">
            <h3 id="order-form-title">Novo naročilo</h3>

            <form onSubmit={handleSubmit} noValidate>
              <div className="form-group">
                <label htmlFor="order-type">Vrsta izdelka</label>
                <select
                  id="order-type"
                  value={values.type}
                  onChange={(event) => updateField("type", event.target.value as FormValues["type"])}
                  required
                >
                  <option value="">Izberi vrsto</option>
                  {Object.entries(TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="order-size">Velikost</label>
                <select
                  id="order-size"
                  value={values.size}
                  onChange={(event) => updateField("size", event.target.value as FormValues["size"])}
                  required
                >
                  <option value="">Izberi velikost</option>
                  {Object.entries(SIZE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="order-quantity">Količina</label>
                <input
                  id="order-quantity"
                  type="number"
                  min={MIN_QUANTITY}
                  max={MAX_QUANTITY}
                  step={1}
                  value={values.quantity}
                  onChange={(event) => updateField("quantity", event.target.value)}
                  required
                />
                <span className="input-hint">
                  Celo število od {MIN_QUANTITY} do {MAX_QUANTITY}.
                </span>
              </div>

              <div className="form-group">
                <label htmlFor="order-fulfillment">Način izvedbe</label>
                <select
                  id="order-fulfillment"
                  value={values.fulfillmentMethod}
                  onChange={(event) =>
                    updateField("fulfillmentMethod", event.target.value as FormValues["fulfillmentMethod"])
                  }
                  required
                >
                  <option value="">Izberi način</option>
                  {Object.entries(FULFILLMENT_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="order-date">Želeni datum</label>
                <input
                  id="order-date"
                  type="date"
                  min={today}
                  max={maxDate}
                  value={values.requestedDate}
                  onChange={(event) => updateField("requestedDate", event.target.value)}
                  required
                />
                <span className="input-hint">
                  Od {formatDate(today)} do {formatDate(maxDate)}.
                </span>
              </div>

              <div className="form-group">
                <label htmlFor="order-note">Opomba (neobvezno)</label>
                <textarea
                  id="order-note"
                  rows={4}
                  maxLength={MAX_NOTE_LENGTH}
                  placeholder="Želje glede barv, cvetja ali priložnosti"
                  value={values.note}
                  onChange={(event) => updateField("note", event.target.value)}
                />
                <span className="input-hint">
                  {values.note.length}/{MAX_NOTE_LENGTH} znakov
                </span>
                {values.fulfillmentMethod === "DELIVERY" && (
                  <p className="delivery-hint">{DELIVERY_HINT}</p>
                )}
              </div>

              {formError && (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              )}

              <button type="submit" className="flower-order-submit" disabled={submitting}>
                {submitting ? "Oddajanje ..." : "Oddaj naročilo"}
              </button>
            </form>
          </section>

          <div className="flower-order-side">
            {submittedOrder && (
              <section className="flower-order-card order-summary" aria-labelledby="order-summary-title">
                <h3 id="order-summary-title">Naročilo je oddano</h3>
                <p className="form-message" role="status">
                  Hvala! Naročilo smo prejeli in ga bomo kmalu pregledali.
                </p>
                <dl>
                  <dt>Vrsta</dt>
                  <dd>{TYPE_LABELS[submittedOrder.type]}</dd>
                  <dt>Velikost</dt>
                  <dd>{SIZE_LABELS[submittedOrder.size]}</dd>
                  <dt>Količina</dt>
                  <dd>{submittedOrder.quantity}</dd>
                  <dt>Način izvedbe</dt>
                  <dd>{FULFILLMENT_LABELS[submittedOrder.fulfillmentMethod]}</dd>
                  <dt>Datum</dt>
                  <dd>{formatDate(submittedOrder.requestedDate)}</dd>
                  <dt>Opomba</dt>
                  <dd>{submittedOrder.note ?? "Brez opombe"}</dd>
                  <dt>Status</dt>
                  <dd>{STATUS_LABELS[submittedOrder.status]}</dd>
                </dl>
              </section>
            )}

            <section className="flower-order-card" aria-labelledby="order-list-title">
              <h3 id="order-list-title">Moja naročila</h3>

              {ordersLoading && <p className="order-list-empty">Nalaganje naročil ...</p>}

              {!ordersLoading && ordersError && (
                <p className="form-error" role="alert">
                  {ordersError}
                </p>
              )}

              {!ordersLoading && !ordersError && orders.length === 0 && (
                <p className="order-list-empty">Še nimaš oddanih naročil.</p>
              )}

              {orders.length > 0 && (
                <ul className="order-list">
                  {orders.map((order) => (
                    <li key={order.id} className="order-list-item">
                      <div>
                        <strong>
                          {TYPE_LABELS[order.type]} · {order.quantity}×
                        </strong>
                        <span>{formatDate(order.requestedDate)}</span>
                      </div>
                      <span className={`order-status order-status-${order.status.toLowerCase()}`}>
                        {STATUS_LABELS[order.status]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}

export default FlowerOrderPage;
