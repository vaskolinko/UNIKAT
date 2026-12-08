import { useEffect, useState } from "react";
import "../App.css";
import { API_URL } from "../config";
import type {
  FlowerOrderDecision,
  FlowerOrderDecisionInput,
  OrderStatus,
  OwnerFlowerOrder,
} from "../types";
import { formatDate } from "../utils/flowerOrderDate";
import {
  FULFILLMENT_LABELS,
  SIZE_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
} from "../utils/flowerOrderLabels";

const MAX_REASON_LENGTH = 500;
const CONNECTION_ERROR = "Povezava s strežnikom ni uspela.";
const FORBIDDEN_MESSAGE = "Za to stran nimaš pravic.";

type StatusFilter = OrderStatus | "";

const FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "", label: "Vsa" },
  { value: "PENDING", label: STATUS_LABELS.PENDING },
  { value: "APPROVED", label: STATUS_LABELS.APPROVED },
  { value: "REJECTED", label: STATUS_LABELS.REJECTED },
];

// Čas oddaje in odločitve sta časovna žiga, prikazana po času v Ljubljani
const timestampFormat = new Intl.DateTimeFormat("sl-SI", {
  timeZone: "Europe/Ljubljana",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatTimestamp(value: string): string {
  return timestampFormat.format(new Date(value));
}

function ordersUrl(filter: StatusFilter): string {
  const base = `${API_URL}/api/owner/flower-orders`;
  return filter ? `${base}?status=${filter}` : base;
}

function OwnerFlowerOrdersPage() {
  const [filter, setFilter] = useState<StatusFilter>("");
  const [reloadKey, setReloadKey] = useState(0);
  const [orders, setOrders] = useState<OwnerFlowerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [orderErrors, setOrderErrors] = useState<Record<string, string>>({});
  // Sporočilo nad seznamom, ki ostane vidno tudi po ponovnem nalaganju
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let cancelled = false;

    const loadOrders = async () => {
      try {
        const response = await fetch(ordersUrl(filter), { credentials: "include" });
        const data = await response.json();

        if (cancelled) {
          return;
        }

        if (!response.ok) {
          setOrders([]);
          setLoadError(
            response.status === 403
              ? FORBIDDEN_MESSAGE
              : data.message || "Naročil ni bilo mogoče naložiti."
          );
          return;
        }

        setLoadError("");
        setOrders(data.orders);
      } catch {
        if (!cancelled) {
          setLoadError(CONNECTION_ERROR);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadOrders();

    return () => {
      cancelled = true;
    };
  }, [filter, reloadKey]);

  const reload = () => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  const handleFilterChange = (value: StatusFilter) => {
    setLoading(true);
    setRejectingId(null);
    setOrderErrors({});
    setNotice("");
    setFilter(value);
  };

  const setOrderError = (orderId: string, message: string) => {
    setOrderErrors((current) => ({ ...current, [orderId]: message }));
  };

  const startRejecting = (orderId: string) => {
    setRejectingId(orderId);
    setReason("");
  };

  const cancelRejecting = () => {
    setRejectingId(null);
    setReason("");
  };

  const submitDecision = async (orderId: string, decision: FlowerOrderDecision) => {
    const trimmedReason = reason.trim();

    // Enako pravilo kot na strežniku. Služi samo udobju, odloča strežnik.
    if (decision === "REJECTED" && trimmedReason.length > MAX_REASON_LENGTH) {
      setOrderError(orderId, `Razlog mora biti besedilo z največ ${MAX_REASON_LENGTH} znaki.`);
      return;
    }

    const body: FlowerOrderDecisionInput =
      decision === "REJECTED"
        ? { decision, reason: trimmedReason === "" ? null : trimmedReason }
        : { decision };

    setSubmittingId(orderId);
    setOrderError(orderId, "");
    setNotice("");

    try {
      const response = await fetch(`${API_URL}/api/owner/flower-orders/${orderId}/decision`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const data = await response.json();

      if (!response.ok) {
        const message = data.message || "Shranjevanje odločitve ni uspelo.";

        // O naročilu je medtem že bilo odločeno: sporočilo prikažemo nad
        // seznamom in naložimo dejansko stanje (naročilo lahko izgine s seznama).
        if (response.status === 409) {
          setRejectingId(null);
          setNotice(message);
          reload();
          return;
        }

        setOrderError(orderId, message);
        return;
      }

      const updated: OwnerFlowerOrder = data.order;
      setOrders((current) =>
        filter && updated.status !== filter
          ? current.filter((order) => order.id !== updated.id)
          : current.map((order) => (order.id === updated.id ? updated : order))
      );
      setRejectingId(null);
      setReason("");
    } catch {
      setOrderError(orderId, CONNECTION_ERROR);
    } finally {
      setSubmittingId(null);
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
        <p className="home-overline">UPRAVLJANJE NAROČIL</p>
        <h2>Naročila šopkov in aranžmajev</h2>

        <section className="flower-order-card owner-orders" aria-labelledby="owner-orders-title">
          <div className="owner-orders-header">
            <h3 id="owner-orders-title">Prejeta naročila</h3>

            <div className="form-group owner-orders-filter">
              <label htmlFor="status-filter">Status</label>
              <select
                id="status-filter"
                value={filter}
                onChange={(event) => handleFilterChange(event.target.value as StatusFilter)}
              >
                {FILTER_OPTIONS.map((option) => (
                  <option key={option.value || "ALL"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {notice && (
            <p className="form-error" role="alert">
              {notice}
            </p>
          )}

          {loading && <p className="order-list-empty">Nalaganje naročil ...</p>}

          {!loading && loadError && (
            <p className="form-error" role="alert">
              {loadError}
            </p>
          )}

          {!loading && !loadError && orders.length === 0 && (
            <p className="order-list-empty">Ni naročil s tem statusom.</p>
          )}

          {!loading && !loadError && orders.length > 0 && (
            <ul className="owner-order-list">
              {orders.map((order) => {
                const isSubmitting = submittingId === order.id;
                const isRejecting = rejectingId === order.id;
                const orderError = orderErrors[order.id];

                return (
                  <li
                    key={order.id}
                    className="owner-order-item"
                    aria-label={`Naročilo: ${order.user.firstName} ${order.user.lastName}`}
                  >
                    <div className="owner-order-heading">
                      <strong>
                        {order.user.firstName} {order.user.lastName}
                      </strong>
                      <span className={`order-status order-status-${order.status.toLowerCase()}`}>
                        {STATUS_LABELS[order.status]}
                      </span>
                    </div>

                    <dl className="owner-order-details">
                      <dt>Vrsta</dt>
                      <dd>{TYPE_LABELS[order.type]}</dd>
                      <dt>Velikost</dt>
                      <dd>{SIZE_LABELS[order.size]}</dd>
                      <dt>Količina</dt>
                      <dd>{order.quantity}</dd>
                      <dt>Želeni datum</dt>
                      <dd>{formatDate(order.requestedDate)}</dd>
                      <dt>Način izvedbe</dt>
                      <dd>{FULFILLMENT_LABELS[order.fulfillmentMethod]}</dd>
                      <dt>Opomba</dt>
                      <dd>{order.note ?? "Brez opombe"}</dd>
                      <dt>Oddano</dt>
                      <dd>{formatTimestamp(order.createdAt)}</dd>
                      {order.decidedAt && (
                        <>
                          <dt>Odločeno</dt>
                          <dd>{formatTimestamp(order.decidedAt)}</dd>
                        </>
                      )}
                      {order.status === "REJECTED" && order.decisionReason && (
                        <>
                          <dt>Razlog zavrnitve</dt>
                          <dd>{order.decisionReason}</dd>
                        </>
                      )}
                    </dl>

                    {orderError && (
                      <p className="form-error" role="alert">
                        {orderError}
                      </p>
                    )}

                    {order.status === "PENDING" && !isRejecting && (
                      <div className="owner-order-actions">
                        <button
                          type="button"
                          className="decision-approve"
                          disabled={isSubmitting}
                          onClick={() => submitDecision(order.id, "APPROVED")}
                        >
                          Potrdi
                        </button>
                        <button
                          type="button"
                          className="decision-reject"
                          disabled={isSubmitting}
                          onClick={() => startRejecting(order.id)}
                        >
                          Zavrni
                        </button>
                      </div>
                    )}

                    {order.status === "PENDING" && isRejecting && (
                      <div className="owner-order-reject">
                        <div className="form-group">
                          <label htmlFor={`reason-${order.id}`}>Razlog zavrnitve (neobvezno)</label>
                          <textarea
                            id={`reason-${order.id}`}
                            rows={3}
                            maxLength={MAX_REASON_LENGTH}
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                          />
                          <span className="input-hint">
                            {reason.length}/{MAX_REASON_LENGTH} znakov
                          </span>
                        </div>

                        <div className="owner-order-actions">
                          <button
                            type="button"
                            className="decision-reject"
                            disabled={isSubmitting}
                            onClick={() => submitDecision(order.id, "REJECTED")}
                          >
                            {isSubmitting ? "Shranjevanje ..." : "Potrdi zavrnitev"}
                          </button>
                          <button
                            type="button"
                            className="decision-cancel"
                            disabled={isSubmitting}
                            onClick={cancelRejecting}
                          >
                            Prekliči
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </section>
    </main>
  );
}

export default OwnerFlowerOrdersPage;
