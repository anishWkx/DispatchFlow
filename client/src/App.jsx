import DispatchMap from "./dispatchMap.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bike,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  EyeOff,
  Gauge,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Moon,
  Package,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Timer,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import "./App.css";
import locationConfig from "../../shared/locations.json";

const API = (
  import.meta.env.VITE_API_URL || "https://dispatchflow-as2e.onrender.com"
).replace(/\/+$/, "");

const ACTIVE_STATUSES = ["assigned", "picked_up", "in_transit"];

const emptyAnalytics = {
  waiting: 0,
  active: 0,
  completed: 0,
  failed: 0,
  delayed: 0,
  successRate: 0,
  averageProcessingTimeMs: 0,
};

function formatStatus(status) {
  const key = String(status || "").toLowerCase();
  const labels = {
    pending: "Pending",
    waiting: "Waiting",
    "waiting-children": "Waiting",
    active: "In progress",
    processing: "Processing",
    assigned: "Assigned",
    picked_up: "Picked up",
    in_transit: "In transit",
    delivered: "Delivered",
    completed: "Completed",
    failed: "Failed",
    delayed: "Retry scheduled",
    available: "Available",
    busy: "Busy",
  };

  return labels[key] || (status ? String(status).replaceAll("_", " ") : "Unknown");
}

function getProgress(delivery) {
  if (!delivery) return 0;

  if (["completed", "delivered"].includes(String(delivery.status || "").toLowerCase())) {
    return 100;
  }

  const progressValue =
    delivery.progress && typeof delivery.progress === "object"
      ? delivery.progress.percentage
      : delivery.progress;

  const progress = Number(progressValue);

  if (Number.isFinite(progress) && progress > 0) {
    return Math.min(100, Math.max(0, progress));
  }

  const fallbackByStatus = {
    assigned: 20,
    picked_up: 45,
    in_transit: 75,
  };
  return fallbackByStatus[String(delivery.status || "").toLowerCase()] || 0;
}

function formatTime(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getLocalDateKey(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDuration(milliseconds) {
  if (!milliseconds) return "—";

  const seconds = milliseconds / 1000;
  return seconds >= 60
    ? `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`
    : `${seconds.toFixed(1)}s`;
}

function isTokenExpired(token) {
  if (!token || typeof token !== "string") return true;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return true;

    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64));

    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function getAuthHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

function getInitials(name) {
  const parts = String(name || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatSeconds(value) {
  return value == null ? "—" : `${Number(value).toFixed(2)}s`;
}

function AuthScreen({ onAuthenticated, onClose, initialMessage = "", theme = "dark" }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState(initialMessage);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMessage(initialMessage);
  }, [initialMessage]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");

    try {
      if (mode === "register") {
        const registerResponse = await fetch(`${API}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });

        const registerData = await registerResponse.json();

        if (!registerResponse.ok || !registerData.success) {
          throw new Error(registerData.message || "Registration failed.");
        }
      }

      const response = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok || !data.success || !data.token) {
        throw new Error(data.message || "Login failed.");
      }

      onAuthenticated(data.token, data.user);
    } catch (err) {
      setMessage(err.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={`auth-screen ${theme === "light" ? "light-theme" : ""}`}>
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-brand">
          <div className="auth-brand-mark">
            <Truck size={22} />
          </div>
          <h1>DispatchFlow</h1>
          <p>Delivery Operations Console</p>
        </div>

        <div className="auth-heading">
          <h2>{mode === "login" ? "Welcome back" : "Create operator account"}</h2>
          <p className="auth-description">
            {mode === "login"
              ? "Sign in with an Admin or Operator account to dispatch jobs."
              : "Register an operator account to create and track live deliveries."}
          </p>
        </div>

        <div className="auth-fields">
          {mode === "register" && (
            <label className="field-group">
              <span className="field-label-text">Full name</span>
              <input
                type="text"
                className="field-input"
                placeholder="Alex Morgan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          )}

          <label className="field-group">
            <span className="field-label-text">Email address</span>
            <input
              type="email"
              className="field-input"
              placeholder="operator@dispatchflow.app"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="field-group">
            <span className="field-label-text">Password</span>
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                className="field-input"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>
        </div>

        {message && <p className="auth-error">{message}</p>}

        <button
          type="submit"
          className="btn btn-primary auth-submit"
          disabled={submitting}
        >
          {submitting
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : "Create account"}
        </button>

        <p className="auth-switch">
          {mode === "login" ? "New to DispatchFlow?" : "Already have an account?"}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setMessage("");
            }}
          >
            {mode === "login" ? "Register" : "Sign in"}
          </button>
        </p>

        {onClose && (
          <button
            type="button"
            className="btn btn-ghost auth-submit"
            onClick={onClose}
          >
            <ArrowLeft size={14} />
            Back to public dashboard
          </button>
        )}
      </form>
    </main>
  );
}

function CreateDelivery({ onCreated, token, onUnauthorized, onNotify }) {
  const [pickup, setPickup] = useState("VIT-AP Campus");
  const [dropoff, setDropoff] = useState("Namburu");
  const [priority, setPriority] = useState("normal");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const sameRoute = pickup === dropoff;

  async function handleSubmit(event) {
    event.preventDefault();
    if (sameRoute) {
      setIsError(true);
      setMessage("Pickup and drop-off locations must be different.");
      return;
    }

    setSubmitting(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(`${API}/api/deliveries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ pickup, dropoff, priority }),
      });

      if (response.status === 401) {
        if (onUnauthorized) {
          onUnauthorized("Your session has expired. Please sign in again.");
        }
        return;
      }

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not create delivery.");
      }

      const successText = `Job #${data.jobId} queued (${pickup} → ${dropoff}).`;
      setMessage(successText);
      if (onNotify) onNotify(successText, "success");
      await onCreated(data.jobId);
    } catch (error) {
      const errorText = error.message || "Could not connect to the backend.";
      setIsError(true);
      setMessage(errorText);
      if (onNotify) onNotify(errorText, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="rail-form" onSubmit={handleSubmit}>
      <div className="rail-section-label">
        <span>New dispatch job</span>
        <span>BullMQ</span>
      </div>

      <label className="field-group">
        <span className="field-label-text">Pickup hub</span>
        <select
          className="field-select"
          value={pickup}
          onChange={(event) => {
            setPickup(event.target.value);
            setMessage("");
          }}
          required
        >
          {locationConfig.locations.map((location) => (
            <option key={location.name} value={location.name}>
              {location.name}
            </option>
          ))}
        </select>
      </label>

      <label className="field-group">
        <span className="field-label-text">Drop-off hub</span>
        <select
          className="field-select"
          value={dropoff}
          onChange={(event) => {
            setDropoff(event.target.value);
            setMessage("");
          }}
          required
        >
          {locationConfig.locations.map((location) => (
            <option key={location.name} value={location.name}>
              {location.name}
            </option>
          ))}
        </select>
      </label>

      <div className={`route-preview-card ${sameRoute ? "is-invalid" : ""}`}>
        {sameRoute ? (
          <span>Select two different hubs to dispatch.</span>
        ) : (
          <>
            <strong>{pickup}</strong>
            <ArrowRight size={14} />
            <strong>{dropoff}</strong>
          </>
        )}
      </div>

      <div className="field-group">
        <span className="field-label-text">Priority</span>
        <div className="priority-segmented" role="radiogroup" aria-label="Delivery priority">
          {["high", "normal", "low"].map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={priority === option}
              className={`priority-option ${option} ${
                priority === option ? "is-active" : ""
              }`}
              onClick={() => setPriority(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      <button
        type="submit"
        className="btn btn-primary"
        disabled={submitting || sameRoute}
      >
        <Plus size={15} />
        {submitting ? "Queueing job…" : "Create delivery"}
      </button>

      {message && (
        <p role="status" className={`form-feedback ${isError ? "is-error" : ""}`}>
          {message}
        </p>
      )}
    </form>
  );
}

function DeliveryDetailsDrawer({
  isOpen,
  delivery,
  loading,
  error,
  onClose,
  onFocusMap,
}) {
  const [activeTab, setActiveTab] = useState("timeline");

  useEffect(() => {
    setActiveTab("timeline");
  }, [delivery?.id]);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const progress = getProgress(delivery);
  const statusLabel = formatStatus(delivery?.status);
  const driverName =
    delivery?.result?.driverName ||
    delivery?.result?.driver?.name ||
    delivery?.progress?.driverRecommendations?.[0]?.driverName ||
    "Not assigned yet";

  const driverRecommendations =
    delivery?.result?.driverRecommendations ||
    delivery?.progress?.driverRecommendations ||
    [];

  const timeline = delivery?.timeline || {};
  const rawStatus = String(delivery?.status || "").toLowerCase();

  const currentStageRank =
    {
      pending: 0,
      waiting: 0,
      assigned: 1,
      picked_up: 2,
      in_transit: 3,
      delivered: 4,
      completed: 4,
    }[rawStatus] ?? 0;

  const timelineStages = [
    { label: "Driver assigned", timestamp: timeline.assignedAt, rank: 1 },
    { label: "Order picked up", timestamp: timeline.pickedUpAt, rank: 2 },
    { label: "In transit", timestamp: timeline.inTransitAt, rank: 3 },
    { label: "Delivered", timestamp: timeline.deliveredAt, rank: 4 },
  ];

  return (
    <div
      className="drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="details-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={delivery ? `Delivery #${delivery.id} details` : "Delivery details"}
      >
        <div className="drawer-header">
          <div>
            <span className="drawer-eyebrow">DELIVERY INSPECTOR</span>
            <h3>{delivery ? `Job #${delivery.id}` : loading ? "Loading job…" : "Delivery details"}</h3>
          </div>

          <div className="drawer-header-actions">
            {delivery && onFocusMap && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => onFocusMap(delivery.id)}
                title="Focus this delivery on the fleet map"
              >
                <MapIcon size={14} />
                Map
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onClose}
              aria-label="Close delivery details"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="drawer-loading">
            <RefreshCw size={20} className="refresh-spinning" />
            <span>Fetching latest job telemetry…</span>
          </div>
        ) : error ? (
          <div className="drawer-error-state">
            <AlertTriangle size={22} />
            <strong>Unable to load delivery</strong>
            <span>{error}</span>
          </div>
        ) : delivery ? (
          <>
            <div className="drawer-summary">
              <div className="details-status-line">
                <span className={`status-badge ${rawStatus}`}>
                  {statusLabel}
                </span>
                <span className={`priority ${delivery.priority}`}>
                  {delivery.priority || "normal"} priority
                </span>
              </div>

              <div className="drawer-route-card">
                <div className="drawer-route-point">
                  <span>Pickup</span>
                  <strong>{delivery.pickup}</strong>
                </div>
                <ArrowRight size={16} style={{ color: "var(--text-subtle)", flexShrink: 0 }} />
                <div className="drawer-route-point" style={{ textAlign: "right" }}>
                  <span>Drop-off</span>
                  <strong>{delivery.dropoff}</strong>
                </div>
              </div>

              <div className="drawer-progress-row">
                <span>Lifecycle completion</span>
                <strong>{progress}%</strong>
              </div>
              <div className="tracking-progress-track">
                <div
                  className="tracking-progress-fill"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            <div className="drawer-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "timeline"}
                className={`drawer-tab ${activeTab === "timeline" ? "is-active" : ""}`}
                onClick={() => setActiveTab("timeline")}
              >
                <Clock3 size={14} />
                Timeline
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "ml"}
                className={`drawer-tab ${activeTab === "ml" ? "is-active" : ""}`}
                onClick={() => setActiveTab("ml")}
              >
                <Sparkles size={14} />
                ML Ranking
                {driverRecommendations.length > 0 && (
                  <span className="rail-tab-count">{driverRecommendations.length}</span>
                )}
              </button>
            </div>

            <div className="drawer-body">
              {activeTab === "timeline" ? (
                <>
                  <div className="delivery-timeline">
                    <div className="delivery-timeline-heading">
                      <h4>Delivery milestones</h4>
                      <span>LIVE TRACKING</span>
                    </div>

                    <div className="delivery-timeline-list">
                      {timelineStages.map((stage) => {
                        const completed =
                          Boolean(stage.timestamp) || currentStageRank > stage.rank;
                        const active = !completed && currentStageRank === stage.rank;

                        return (
                          <div
                            className={`delivery-timeline-item ${
                              completed ? "is-completed" : active ? "is-active" : ""
                            }`}
                            key={stage.rank}
                          >
                            <div className="delivery-timeline-marker">
                              {completed ? <CheckCircle2 size={14} /> : null}
                            </div>

                            <div className="delivery-timeline-content">
                              <strong>{stage.label}</strong>
                              <span>
                                {stage.timestamp
                                  ? formatTime(stage.timestamp)
                                  : completed
                                    ? "Completed"
                                    : active
                                      ? "In progress"
                                      : "Waiting"}
                              </span>
                            </div>

                            <span className="delivery-timeline-state">
                              {completed ? "Done" : active ? "Active" : "Pending"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="details-info-list">
                    <div className="details-info-row">
                      <div className="details-info-icon">
                        <UserRound size={15} />
                      </div>
                      <div>
                        <span>Assigned driver</span>
                        <strong>{driverName}</strong>
                      </div>
                    </div>

                    <div className="details-info-row">
                      <div className="details-info-icon">
                        <CalendarClock size={15} />
                      </div>
                      <div>
                        <span>Created</span>
                        <strong>
                          {formatTime(delivery.createdAt || delivery.created_at)}
                        </strong>
                      </div>
                    </div>

                    {delivery.result?.completedAt && (
                      <div className="details-info-row">
                        <div className="details-info-icon">
                          <CheckCircle2 size={15} />
                        </div>
                        <div>
                          <span>Completed at</span>
                          <strong>{formatTime(delivery.result.completedAt)}</strong>
                        </div>
                      </div>
                    )}
                  </div>

                  {delivery.failedReason && (
                    <div className="details-failure">
                      <AlertTriangle size={16} />
                      <div>
                        <strong>Failure reason</strong>
                        <p>{delivery.failedReason}</p>
                      </div>
                    </div>
                  )}
                </>
              ) : driverRecommendations.length === 0 ? (
                <div className="rail-empty">
                  <Sparkles size={22} />
                  <span>No ML driver recommendation snapshot stored for this job yet.</span>
                </div>
              ) : (
                <>
                  <div className="smart-recommendation-list">
                    {driverRecommendations.map((candidate) => (
                      <div
                        className={`smart-recommendation-item ${
                          candidate.rank === 1 ? "is-recommended" : ""
                        }`}
                        key={candidate.driverId}
                      >
                        <div className="smart-rec-top">
                          <div className="smart-recommendation-rank">
                            {candidate.rank === 1 ? "★" : `#${candidate.rank}`}
                          </div>

                          <div className="smart-recommendation-driver">
                            <strong>{candidate.driverName}</strong>
                            <span>
                              {candidate.rank === 1
                                ? "Lowest predicted ETA"
                                : `+${Number(
                                    candidate.differenceFromBestSeconds / 60
                                  ).toFixed(1)} min slower`}
                            </span>
                          </div>

                          <div className="smart-recommendation-eta">
                            <strong>
                              {Number(candidate.predictedEtaMinutes).toFixed(1)}m
                            </strong>
                            {candidate.rank === 1 && <span>Selected</span>}
                          </div>
                        </div>

                        <div className="smart-driver-factor-grid">
                          <div>
                            <span>Avg speed</span>
                            <strong>
                              {Number(candidate.avgSpeedKmph).toFixed(1)} km/h
                            </strong>
                          </div>
                          <div>
                            <span>Pickup delay</span>
                            <strong>
                              {Number(candidate.pickupDelaySeconds).toFixed(0)}s
                            </strong>
                          </div>
                          <div>
                            <span>To pickup</span>
                            <strong>
                              {Number(candidate.driverToPickupKm).toFixed(2)} km
                            </strong>
                          </div>
                          <div>
                            <span>Trip dist.</span>
                            <strong>
                              {Number(candidate.pickupToDropoffKm).toFixed(2)} km
                            </strong>
                          </div>
                          <div>
                            <span>Traffic</span>
                            <strong>
                              {Number(candidate.trafficMultiplier).toFixed(2)}×
                            </strong>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="smart-recommendation-note">
                    Ranked by TensorFlow.js predicted ETA among available drivers
                    using the same traffic assumption. Predictions are estimates,
                    not guaranteed arrival times.
                  </p>
                </>
              )}
            </div>
          </>
        ) : null}
      </aside>
    </div>
  );
}

function EtaAnalytics({ token, onUnauthorized }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setRefreshing(true);
    setError("");

    try {
      const headers = getAuthHeaders(token);
      const response = await fetch(
        `${API}/api/deliveries/analytics/eta`,
        headers ? { headers } : undefined
      );

      if (response.status === 401 && token) {
        if (onUnauthorized) {
          onUnauthorized("Your session has expired. Please sign in again.");
        }
        return;
      }

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Could not load ETA analytics.");
      }

      setData(result);
    } catch (err) {
      setError(err.message || "Could not load ETA analytics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const analytics = data?.analytics;
  const ml = analytics?.mlModel;
  const baseline = analytics?.formulaBaseline;
  const comparisons = useMemo(() => data?.comparisons || [], [data]);

  const driverStats = useMemo(() => {
    return Object.values(
      comparisons.reduce((groups, row) => {
        const name = row.driverName || "Unknown driver";

        if (!groups[name]) {
          groups[name] = {
            name,
            deliveries: 0,
            mlErrorTotal: 0,
            baselineErrorTotal: 0,
          };
        }

        groups[name].deliveries += 1;
        groups[name].mlErrorTotal += Number(row.mlAbsoluteErrorSeconds) || 0;
        groups[name].baselineErrorTotal +=
          Number(row.baselineAbsoluteErrorSeconds) || 0;

        return groups;
      }, {})
    )
      .map((driver) => {
        const mlMae = driver.mlErrorTotal / driver.deliveries;
        const baselineMae = driver.baselineErrorTotal / driver.deliveries;

        return {
          ...driver,
          mlMae,
          baselineMae,
          improvement:
            baselineMae > 0
              ? ((baselineMae - mlMae) / baselineMae) * 100
              : null,
        };
      })
      .sort((a, b) => a.mlMae - b.mlMae);
  }, [comparisons]);

  const errorRankedRows = useMemo(
    () =>
      [...comparisons].sort(
        (a, b) =>
          (Number(a.mlAbsoluteErrorSeconds) || 0) -
          (Number(b.mlAbsoluteErrorSeconds) || 0)
      ),
    [comparisons]
  );

  const mostAccurateDelivery = errorRankedRows[0] || null;
  const leastAccurateDelivery =
    errorRankedRows[errorRankedRows.length - 1] || null;

  const errorBuckets = [
    {
      label: "0–30 sec",
      count: comparisons.filter((row) => Number(row.mlAbsoluteErrorSeconds) <= 30)
        .length,
    },
    {
      label: "31–60 sec",
      count: comparisons.filter(
        (row) =>
          Number(row.mlAbsoluteErrorSeconds) > 30 &&
          Number(row.mlAbsoluteErrorSeconds) <= 60
      ).length,
    },
    {
      label: "61–120 sec",
      count: comparisons.filter(
        (row) =>
          Number(row.mlAbsoluteErrorSeconds) > 60 &&
          Number(row.mlAbsoluteErrorSeconds) <= 120
      ).length,
    },
    {
      label: "120+ sec",
      count: comparisons.filter((row) => Number(row.mlAbsoluteErrorSeconds) > 120)
        .length,
    },
  ];

  const maxDeliveryError = Math.max(
    1,
    ...comparisons.flatMap((row) => [
      Number(row.mlAbsoluteErrorSeconds) || 0,
      Number(row.baselineAbsoluteErrorSeconds) || 0,
    ])
  );

  const chartRows = useMemo(
    () =>
      [...comparisons].sort((a, b) => Number(a.deliveryId) - Number(b.deliveryId)),
    [comparisons]
  );

  const chartValues = chartRows.flatMap((row) => [
    Number(row.predictedEtaSeconds) || 0,
    Number(row.simulatedEtaSeconds) || 0,
  ]);

  const chartMin = chartValues.length
    ? Math.max(0, Math.floor((Math.min(...chartValues) * 0.9) / 100) * 100)
    : 0;

  const chartMax = chartValues.length
    ? Math.ceil((Math.max(...chartValues) * 1.1) / 100) * 100
    : 1;

  const chartX = (index) => {
    const left = 58;
    const right = 24;
    const plotWidth = 820 - left - right;
    return chartRows.length <= 1
      ? left + plotWidth / 2
      : left + (index / (chartRows.length - 1)) * plotWidth;
  };

  const chartY = (value) => {
    const top = 22;
    const bottom = 44;
    const plotHeight = 290 - top - bottom;
    return top + ((chartMax - value) / (chartMax - chartMin || 1)) * plotHeight;
  };

  const mlChartPoints = chartRows
    .map(
      (row, index) =>
        `${chartX(index)},${chartY(Number(row.predictedEtaSeconds) || 0)}`
    )
    .join(" ");

  const simulatedChartPoints = chartRows
    .map(
      (row, index) =>
        `${chartX(index)},${chartY(Number(row.simulatedEtaSeconds) || 0)}`
    )
    .join(" ");

  const maxMae = Math.max(
    Number(ml?.maeSeconds) || 0,
    Number(baseline?.maeSeconds) || 0,
    1
  );

  const hoveredRow = hoveredIndex != null ? chartRows[hoveredIndex] : null;

  function errorLabel(value) {
    if (value > 0) return "Under";
    if (value < 0) return "Over";
    return "Exact";
  }

  return (
    <section className="page-stack">
      <div className="panel-heading" style={{ padding: "0 2px", border: "none" }}>
        <div>
          <h3>Model evaluation & residuals</h3>
          <p>TensorFlow.js neural network vs. deterministic formula baseline.</p>
        </div>

        <button
          type="button"
          className="btn"
          onClick={loadAnalytics}
          disabled={refreshing}
        >
          <RefreshCw size={14} className={refreshing ? "refresh-spinning" : ""} />
          {refreshing ? "Refreshing…" : "Refresh metrics"}
        </button>
      </div>

      {error && (
        <div className="error-banner">
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      {loading ? (
        <article className="panel">
          <div className="skeleton-stack">
            <div className="skeleton-row" />
            <div className="skeleton-row" />
            <div className="skeleton-row" />
          </div>
        </article>
      ) : !data ? (
        <article className="panel">
          <p className="empty-state">No analytics data could be loaded. Try refreshing.</p>
        </article>
      ) : (
        <>
          <div className="eta-data-notice">
            <strong>Simulation dataset</strong>
            <span>
              {analytics.evaluatedDeliveries} evaluated deliveries using simulated
              durations — not real-world measured travel times.
            </span>
          </div>

          <div className="stats-grid">
            <article className="stat-card">
              <div className="stat-top">
                <span>ML model MAE</span>
                <span className="stat-icon is-ml">
                  <Sparkles size={15} />
                </span>
              </div>
              <strong>{formatSeconds(ml?.maeSeconds)}</strong>
              <div className="stat-meta">Mean absolute error</div>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span>Formula baseline MAE</span>
                <span className="stat-icon">
                  <Gauge size={15} />
                </span>
              </div>
              <strong>{formatSeconds(baseline?.maeSeconds)}</strong>
              <div className="stat-meta">Deterministic reference</div>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span>ML model RMSE</span>
                <span className="stat-icon is-amber">
                  <Activity size={15} />
                </span>
              </div>
              <strong>{formatSeconds(ml?.rmseSeconds)}</strong>
              <div className="stat-meta">Root mean squared error</div>
            </article>

            <article className="stat-card">
              <div className="stat-top">
                <span>MAE improvement</span>
                <span className="stat-icon is-live">
                  <CheckCircle2 size={15} />
                </span>
              </div>
              <strong>
                {analytics.maeImprovementPercentage == null
                  ? "—"
                  : `${analytics.maeImprovementPercentage}%`}
              </strong>
              <div className="stat-meta">ML vs. formula baseline</div>
            </article>
          </div>

          {/* 2-Column Bento Row: Error Comparison + Error Distribution */}
          <div className="eta-bento-row">
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Prediction error comparison</h3>
                  <p>Lower MAE indicates smaller average deviation.</p>
                </div>
              </div>

              <div className="eta-bars">
                <div>
                  <div className="eta-bar-label">
                    <strong>TensorFlow.js model</strong>
                    <span>{formatSeconds(ml?.maeSeconds)}</span>
                  </div>
                  <div className="eta-bar-track">
                    <div
                      className="eta-bar-fill eta-ml-bar"
                      style={{
                        width: `${Math.max(
                          3,
                          ((Number(ml?.maeSeconds) || 0) / maxMae) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="eta-bar-label">
                    <strong>Formula baseline</strong>
                    <span>{formatSeconds(baseline?.maeSeconds)}</span>
                  </div>
                  <div className="eta-bar-track">
                    <div
                      className="eta-bar-fill eta-baseline-bar"
                      style={{
                        width: `${Math.max(
                          3,
                          ((Number(baseline?.maeSeconds) || 0) / maxMae) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="eta-secondary-metrics">
                <div>
                  <span>ML avg signed error</span>
                  <strong>{formatSeconds(ml?.averageSignedErrorSeconds)}</strong>
                </div>
                <div>
                  <span>Baseline avg signed error</span>
                  <strong>{formatSeconds(baseline?.averageSignedErrorSeconds)}</strong>
                </div>
              </div>
            </article>

            <article className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Error distribution</h3>
                  <p>Deliveries bucketed by absolute ML error.</p>
                </div>
                <span className="count-pill">{comparisons.length} jobs</span>
              </div>

              <div className="eta-distribution-body">
                {errorBuckets.map((bucket) => {
                  const pct = comparisons.length
                    ? (bucket.count / comparisons.length) * 100
                    : 0;
                  return (
                    <div className="eta-distribution-row" key={bucket.label}>
                      <span>{bucket.label}</span>
                      <div className="eta-distribution-track">
                        <div
                          className="eta-distribution-fill"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <strong>{bucket.count}</strong>
                    </div>
                  );
                })}
              </div>
            </article>
          </div>

          {/* Interactive Trend Chart with Crosshair Tooltip */}
          <article className="panel">
            <div className="panel-heading">
              <div>
                <h3>Prediction vs. simulated ETA</h3>
                <p>Hover any point to inspect predicted and simulated seconds.</p>
              </div>
              <span className="count-pill">{chartRows.length} deliveries</span>
            </div>

            {chartRows.length === 0 ? (
              <p className="empty-state">Complete deliveries to populate the ETA trend.</p>
            ) : (
              <>
                <div className="eta-chart-legend">
                  <span>
                    <i className="eta-legend-dot eta-legend-ml" /> ML predicted ETA
                  </span>
                  <span>
                    <i className="eta-legend-dot eta-legend-simulated" /> Simulated duration
                  </span>
                </div>

                <div className="eta-chart-container">
                  {hoveredRow && (
                    <div className="eta-tooltip-card">
                      <strong>Job #{hoveredRow.deliveryId}</strong>
                      <div className="eta-tooltip-row">
                        <span>ML ETA</span>
                        <span>{formatSeconds(hoveredRow.predictedEtaSeconds)}</span>
                      </div>
                      <div className="eta-tooltip-row">
                        <span>Simulated</span>
                        <span>{formatSeconds(hoveredRow.simulatedEtaSeconds)}</span>
                      </div>
                      <div className="eta-tooltip-row">
                        <span>Abs error</span>
                        <span>{formatSeconds(hoveredRow.mlAbsoluteErrorSeconds)}</span>
                      </div>
                    </div>
                  )}

                  <svg
                    className="eta-line-chart"
                    viewBox="0 0 820 290"
                    role="img"
                    aria-label="Line chart comparing ML predicted ETA and simulated delivery duration"
                    onMouseLeave={() => setHoveredIndex(null)}
                  >
                    {[0, 1, 2, 3, 4].map((tick) => {
                      const value = chartMin + ((chartMax - chartMin) * tick) / 4;
                      const y = chartY(value);

                      return (
                        <g key={tick}>
                          <line
                            x1="58"
                            y1={y}
                            x2="796"
                            y2={y}
                            className="eta-chart-gridline"
                          />
                          <text
                            x="48"
                            y={y + 4}
                            textAnchor="end"
                            className="eta-chart-axis-label"
                          >
                            {Math.round(value).toLocaleString()}
                          </text>
                        </g>
                      );
                    })}

                    {hoveredIndex != null && (
                      <line
                        x1={chartX(hoveredIndex)}
                        y1={22}
                        x2={chartX(hoveredIndex)}
                        y2={246}
                        className="eta-chart-crosshair"
                      />
                    )}

                    <polyline
                      points={mlChartPoints}
                      className="eta-chart-line eta-chart-ml"
                    />
                    <polyline
                      points={simulatedChartPoints}
                      className="eta-chart-line eta-chart-simulated"
                    />

                    {chartRows.map((row, index) => {
                      const active = hoveredIndex === index;
                      const x = chartX(index);
                      return (
                        <g
                          key={row.deliveryId}
                          onMouseEnter={() => setHoveredIndex(index)}
                          style={{ cursor: "crosshair" }}
                        >
                          <rect
                            x={x - 18}
                            y={18}
                            width={36}
                            height={240}
                            fill="transparent"
                          />
                          <circle
                            cx={x}
                            cy={chartY(Number(row.predictedEtaSeconds) || 0)}
                            r={active ? 6.5 : 4.5}
                            className="eta-chart-point eta-chart-ml-point"
                          />
                          <circle
                            cx={x}
                            cy={chartY(Number(row.simulatedEtaSeconds) || 0)}
                            r={active ? 6.5 : 4.5}
                            className="eta-chart-point eta-chart-simulated-point"
                          />
                          <text
                            x={x}
                            y="270"
                            textAnchor="middle"
                            className="eta-chart-axis-label"
                          >
                            #{row.deliveryId}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
                <p className="eta-chart-caption">
                  Values plotted in seconds across completed delivery IDs.
                </p>
              </>
            )}
          </article>

          {/* Driver-wise performance */}
          <article className="panel">
            <div className="panel-heading">
              <div>
                <h3>Driver-wise ETA performance</h3>
                <p>Average absolute prediction error grouped by assigned driver.</p>
              </div>
              <span className="count-pill">{driverStats.length} drivers</span>
            </div>

            {driverStats.length === 0 ? (
              <p className="empty-state">No driver performance data yet.</p>
            ) : (
              <div className="eta-driver-grid">
                {driverStats.map((driver) => (
                  <div className="eta-driver-card" key={driver.name}>
                    <div className="eta-driver-card-heading">
                      <div>
                        <strong>{driver.name}</strong>
                        <span>
                          {driver.deliveries}{" "}
                          {driver.deliveries === 1 ? "delivery" : "deliveries"}
                        </span>
                      </div>
                      <span className="eta-driver-icon">
                        <Bike size={16} />
                      </span>
                    </div>

                    <div className="eta-driver-metrics">
                      <div>
                        <span>ML model MAE</span>
                        <strong>{formatSeconds(driver.mlMae)}</strong>
                      </div>
                      <div>
                        <span>Baseline MAE</span>
                        <strong>{formatSeconds(driver.baselineMae)}</strong>
                      </div>
                    </div>

                    <div
                      className={`eta-driver-improvement ${
                        driver.improvement > 0
                          ? "eta-driver-positive"
                          : driver.improvement < 0
                            ? "eta-driver-negative"
                            : ""
                      }`}
                    >
                      {driver.improvement == null
                        ? "Baseline unavailable"
                        : `${Math.abs(driver.improvement).toFixed(1)}% ${
                            driver.improvement > 0
                              ? "lower error"
                              : driver.improvement < 0
                                ? "higher error"
                                : "same error"
                          } vs baseline`}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>

          {/* Accuracy Highlights & Error Ranking */}
          {comparisons.length > 0 && (
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Delivery-level error breakdown</h3>
                  <p>Most and least accurate predictions ranked side-by-side.</p>
                </div>
                <span className="count-pill">{comparisons.length} records</span>
              </div>

              <div className="eta-accuracy-highlights">
                <div className="eta-highlight-card eta-best-card">
                  <span className="eta-highlight-label">MOST ACCURATE</span>
                  <strong>Job #{mostAccurateDelivery.deliveryId}</strong>
                  <span>{mostAccurateDelivery.driverName}</span>
                  <b>{formatSeconds(mostAccurateDelivery.mlAbsoluteErrorSeconds)} error</b>
                </div>

                <div className="eta-highlight-card eta-worst-card">
                  <span className="eta-highlight-label">LEAST ACCURATE</span>
                  <strong>Job #{leastAccurateDelivery.deliveryId}</strong>
                  <span>{leastAccurateDelivery.driverName}</span>
                  <b>{formatSeconds(leastAccurateDelivery.mlAbsoluteErrorSeconds)} error</b>
                </div>
              </div>

              <div className="eta-error-ranking">
                {errorRankedRows.map((row) => (
                  <div className="eta-error-ranking-row" key={row.deliveryId}>
                    <div className="eta-error-ranking-title">
                      <strong>
                        #{row.deliveryId} · {row.driverName}
                      </strong>
                      <span>ML {formatSeconds(row.mlAbsoluteErrorSeconds)}</span>
                    </div>

                    <div className="eta-ranking-bars">
                      <div className="eta-ranking-track">
                        <div
                          className="eta-ranking-fill eta-ranking-ml"
                          style={{
                            width: `${
                              ((Number(row.mlAbsoluteErrorSeconds) || 0) /
                                maxDeliveryError) *
                              100
                            }%`,
                          }}
                        />
                      </div>
                      <div className="eta-ranking-track">
                        <div
                          className="eta-ranking-fill eta-ranking-baseline"
                          style={{
                            width: `${
                              ((Number(row.baselineAbsoluteErrorSeconds) || 0) /
                                maxDeliveryError) *
                              100
                            }%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="eta-ranking-legend">
                      <span>ML {formatSeconds(row.mlAbsoluteErrorSeconds)}</span>
                      <span>
                        Baseline {formatSeconds(row.baselineAbsoluteErrorSeconds)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          )}

          {/* Raw Comparison Table */}
          <article className="panel">
            <div className="panel-heading">
              <div>
                <h3>Individual comparisons</h3>
                <p>Predicted ETA versus baseline and simulated duration.</p>
              </div>
              <span className="count-pill">
                {analytics.evaluatedDeliveries} evaluated
              </span>
            </div>

            {comparisons.length === 0 ? (
              <p className="empty-state">
                No completed deliveries have prediction records yet.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>JOB</th>
                      <th>DRIVER</th>
                      <th>ML ETA</th>
                      <th>BASELINE</th>
                      <th>SIMULATED</th>
                      <th>ML ERROR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisons.map((row) => (
                      <tr key={row.deliveryId}>
                        <td className="job-id">#{row.deliveryId}</td>
                        <td>{row.driverName}</td>
                        <td className="time-cell">
                          {formatSeconds(row.predictedEtaSeconds)}
                        </td>
                        <td className="time-cell">
                          {formatSeconds(row.baselineEtaSeconds)}
                        </td>
                        <td className="time-cell">
                          {formatSeconds(row.simulatedEtaSeconds)}
                        </td>
                        <td>
                          <span
                            className={`eta-error-label ${
                              row.mlSignedErrorSeconds > 0
                                ? "eta-under"
                                : row.mlSignedErrorSeconds < 0
                                  ? "eta-over"
                                  : ""
                            }`}
                          >
                            {formatSeconds(row.mlAbsoluteErrorSeconds)}
                            <small>{errorLabel(row.mlSignedErrorSeconds)}</small>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>

          <p className="eta-disclaimer">
            {data.interpretation?.limitation ||
              "These results are based on simulated delivery data and do not establish real-world ETA accuracy."}
          </p>
        </>
      )}
    </section>
  );
}

function App() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem("dispatchflow-theme") || "dark"
  );

  useEffect(() => {
    localStorage.setItem("dispatchflow-theme", theme);
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#f4f4f6" : "#050507");
  }, [theme]);

  const [token, setToken] = useState(() => {
    const storedToken = sessionStorage.getItem("dispatchflow_token") || "";
    if (storedToken && isTokenExpired(storedToken)) {
      sessionStorage.removeItem("dispatchflow_token");
      sessionStorage.removeItem("dispatchflow_user");
      return "";
    }
    return storedToken;
  });

  const [user, setUser] = useState(() => {
    const storedToken = sessionStorage.getItem("dispatchflow_token") || "";
    if (!storedToken || isTokenExpired(storedToken)) return null;
    try {
      return JSON.parse(sessionStorage.getItem("dispatchflow_user") || "null");
    } catch {
      return null;
    }
  });

  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [authPromptMessage, setAuthPromptMessage] = useState("");
  const [activePage, setActivePage] = useState("overview");
  const [railTab, setRailTab] = useState("active");
  const [connectionState, setConnectionState] = useState("connecting");
  const [toast, setToast] = useState(null);

  const [deliveries, setDeliveries] = useState([]);
  const [totalDeliveryCount, setTotalDeliveryCount] = useState(0);
  const [drivers, setDrivers] = useState([]);
  const [driverEtaMap, setDriverEtaMap] = useState({});
  const [trackingPositions, setTrackingPositions] = useState({});
  const [analytics, setAnalytics] = useState(emptyAnalytics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const [mapSelectedId, setMapSelectedId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedDelivery, setSelectedDelivery] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [deliverySearch, setDeliverySearch] = useState("");
  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState("");
  const [deliveryPriorityFilter, setDeliveryPriorityFilter] = useState("");
  const [deliveryStartDate, setDeliveryStartDate] = useState("");
  const [deliveryEndDate, setDeliveryEndDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageLimit = 10;

  const notify = useCallback((text, tone = "info") => {
    setToast({ text, tone, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSessionExpired = useCallback(
    (message = "Your session has expired. Please sign in again.") => {
      sessionStorage.removeItem("dispatchflow_token");
      sessionStorage.removeItem("dispatchflow_user");
      setToken("");
      setUser(null);
      setDrawerOpen(false);
      setSelectedDelivery(null);
      setAuthPromptMessage(message);
      setShowAuthScreen(true);
    },
    []
  );

  function handleAuthenticated(newToken, userData) {
    sessionStorage.setItem("dispatchflow_token", newToken);
    sessionStorage.setItem("dispatchflow_user", JSON.stringify(userData));
    setToken(newToken);
    setUser(userData);
    setShowAuthScreen(false);
    setAuthPromptMessage("");
    setError("");
    notify(`Signed in as ${userData?.name || userData?.email}.`, "success");
  }

  function handleLogout() {
    sessionStorage.removeItem("dispatchflow_token");
    sessionStorage.removeItem("dispatchflow_user");
    setToken("");
    setUser(null);
    setDrawerOpen(false);
    setSelectedDelivery(null);
    setError("");
    notify("Signed out of DispatchFlow.");
  }

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);

    try {
      const headers = getAuthHeaders(token);
      const requestOptions = headers ? { headers } : undefined;

      const [deliveryResponse, driverResponse, analyticsResponse] =
        await Promise.all([
          fetch(`${API}/api/deliveries`, requestOptions),
          fetch(`${API}/api/drivers`, requestOptions),
          fetch(`${API}/api/deliveries/analytics/summary`, requestOptions),
        ]);

      if (
        token &&
        (deliveryResponse.status === 401 ||
          driverResponse.status === 401 ||
          analyticsResponse.status === 401)
      ) {
        handleSessionExpired("Your session has expired. Please sign in again.");
        return;
      }

      if (
        !deliveryResponse.ok ||
        !driverResponse.ok ||
        !analyticsResponse.ok
      ) {
        throw new Error("The backend returned an error.");
      }

      const [deliveryData, driverData, analyticsData] = await Promise.all([
        deliveryResponse.json(),
        driverResponse.json(),
        analyticsResponse.json(),
      ]);

      if (
        !deliveryData.success ||
        !driverData.success ||
        !analyticsData.success
      ) {
        throw new Error("One or more API requests failed.");
      }

      setDeliveries(deliveryData.deliveries || []);
      setTotalDeliveryCount(Number(deliveryData.totalCount) || 0);
      setDrivers(driverData.drivers || []);
      setAnalytics({
        ...emptyAnalytics,
        ...analyticsData.analytics,
      });
      setError("");
      setLastUpdated(new Date());
    } catch (err) {
      console.error("Dashboard loading error:", err);
      setError(
        `Cannot connect to backend at ${API}. Start the server or wait a moment if it is waking up.`
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, handleSessionExpired]);

  const loadDriverEtaStats = useCallback(async () => {
    try {
      const headers = getAuthHeaders(token);
      const response = await fetch(
        `${API}/api/deliveries/analytics/eta`,
        headers ? { headers } : undefined
      );
      if (!response.ok) return;
      const result = await response.json();
      if (!result.success) return;

      const grouped = {};
      for (const row of result.comparisons || []) {
        const key = String(row.driverName || "").toLowerCase();
        if (!key) continue;
        if (!grouped[key]) grouped[key] = { total: 0, count: 0 };
        grouped[key].total += Number(row.mlAbsoluteErrorSeconds) || 0;
        grouped[key].count += 1;
      }

      const nextMap = {};
      for (const [key, stat] of Object.entries(grouped)) {
        nextMap[key] = stat.count ? stat.total / stat.count : null;
      }
      setDriverEtaMap(nextMap);
    } catch {
      // Non-critical enrichment for the Drivers view
    }
  }, [token]);

  async function openDeliveryDetails(id) {
    setMapSelectedId(String(id));
    setDrawerOpen(true);
    setSelectedDelivery(null);
    setDetailError("");
    setDetailLoading(true);

    try {
      const headers = getAuthHeaders(token);
      const response = await fetch(
        `${API}/api/deliveries/${id}`,
        headers ? { headers } : undefined
      );

      if (response.status === 401 && token) {
        handleSessionExpired("Your session has expired. Please sign in again.");
        return;
      }
      const data = await response.json();

      if (!response.ok || !data.success || !data.delivery) {
        throw new Error(data.message || "Could not load delivery details.");
      }

      setSelectedDelivery(data.delivery);
    } catch (err) {
      console.error("Delivery details error:", err);
      setDetailError(err.message || "Could not load delivery details.");
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDrawer() {
    setDrawerOpen(false);
  }

  function focusDeliveryOnMap(id) {
    setMapSelectedId(String(id));
    setDrawerOpen(false);
    setActivePage("overview");
  }

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (activePage === "drivers") {
      loadDriverEtaStats();
    }
  }, [activePage, loadDriverEtaStats]);

  useEffect(() => {
    const socketOptions = { reconnection: true };
    if (token) {
      socketOptions.auth = { token };
    }

    const socket = io(API, socketOptions);

    socket.on("connect", () => {
      setConnectionState("live");
    });

    socket.io.on("reconnect", () => {
      loadDashboard();
    });

    socket.on("disconnect", () => {
      setConnectionState("connecting");
    });

    socket.on("connect_error", () => {
      setConnectionState("offline");
    });

    socket.on("delivery:update", () => {
      loadDashboard();
    });

    socket.on("tracking:update", (data) => {
      if (!data || data.deliveryId == null) return;
      setTrackingPositions((previous) => ({
        ...previous,
        [String(data.deliveryId)]: data,
      }));
    });

    return () => {
      socket.disconnect();
    };
  }, [token, loadDashboard]);

  const activeDeliveries = useMemo(
    () =>
      deliveries.filter((delivery) =>
        ACTIVE_STATUSES.includes(String(delivery.status || "").toLowerCase())
      ),
    [deliveries]
  );

  const availableDriverCount = useMemo(
    () =>
      drivers.filter(
        (driver) => String(driver.status || "").toLowerCase() === "available"
      ).length,
    [drivers]
  );

  const filteredDeliveries = useMemo(() => {
    return deliveries.filter((delivery) => {
      const search = deliverySearch.trim().toLowerCase();

      const matchesSearch =
        !search ||
        String(delivery.id).toLowerCase().includes(search) ||
        String(delivery.pickup || "").toLowerCase().includes(search) ||
        String(delivery.dropoff || "").toLowerCase().includes(search);

      const matchesStatus =
        !deliveryStatusFilter || delivery.status === deliveryStatusFilter;

      const matchesPriority =
        !deliveryPriorityFilter || delivery.priority === deliveryPriorityFilter;

      const createdDate = getLocalDateKey(
        delivery.createdAt || delivery.created_at
      );

      const matchesStartDate =
        !deliveryStartDate || (createdDate && createdDate >= deliveryStartDate);

      const matchesEndDate =
        !deliveryEndDate || (createdDate && createdDate <= deliveryEndDate);

      return (
        matchesSearch &&
        matchesStatus &&
        matchesPriority &&
        matchesStartDate &&
        matchesEndDate
      );
    });
  }, [
    deliveries,
    deliverySearch,
    deliveryStatusFilter,
    deliveryPriorityFilter,
    deliveryStartDate,
    deliveryEndDate,
  ]);

  const filteredDeliveryCount = filteredDeliveries.length;
  const totalPages = Math.ceil(filteredDeliveryCount / pageLimit);
  const paginatedDeliveries = filteredDeliveries.slice(
    (currentPage - 1) * pageLimit,
    currentPage * pageLimit
  );

  const hasFilters = Boolean(
    deliverySearch ||
      deliveryStatusFilter ||
      deliveryPriorityFilter ||
      deliveryStartDate ||
      deliveryEndDate
  );

  const exportFilteredDeliveries = () => {
    if (filteredDeliveries.length === 0) return;

    const headers = [
      "Job ID",
      "Pickup",
      "Drop-off",
      "Priority",
      "Status",
      "Created At",
    ];

    const escapeCsv = (value) => {
      let text = value == null ? "" : String(value);
      if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };

    const rows = filteredDeliveries.map((delivery) => [
      delivery.id,
      delivery.pickup,
      delivery.dropoff,
      delivery.priority,
      formatStatus(delivery.status),
      delivery.createdAt || delivery.created_at,
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `dispatchflow-deliveries-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Exported ${filteredDeliveries.length} deliveries to CSV.`, "success");
  };

  const isAuthorizedDispatcher =
    Boolean(token) && (user?.role === "admin" || user?.role === "operator");

  const effectiveConnection = error ? "offline" : connectionState;
  const connectionLabel =
    effectiveConnection === "live"
      ? "Live"
      : effectiveConnection === "offline"
        ? "Offline"
        : "Syncing";

  if (showAuthScreen) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        onClose={() => {
          setShowAuthScreen(false);
          setAuthPromptMessage("");
        }}
        initialMessage={authPromptMessage}
        theme={theme}
      />
    );
  }

  return (
    <main className={`app-shell ${theme === "light" ? "light-theme" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Truck size={18} />
          </div>
          <div className="brand-copy">
            <h1>DispatchFlow</h1>
            <span>OPS CONSOLE</span>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          <button
            type="button"
            className={`nav-item ${activePage === "overview" ? "selected" : ""}`}
            onClick={() => setActivePage("overview")}
          >
            <Activity size={16} />
            Overview
            {activeDeliveries.length > 0 && (
              <span className="nav-item-badge">{activeDeliveries.length}</span>
            )}
          </button>
          <button
            type="button"
            className={`nav-item ${activePage === "deliveries" ? "selected" : ""}`}
            onClick={() => setActivePage("deliveries")}
          >
            <Package size={16} />
            Deliveries
            <span className="nav-item-badge">{totalDeliveryCount}</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activePage === "drivers" ? "selected" : ""}`}
            onClick={() => setActivePage("drivers")}
          >
            <Bike size={16} />
            Drivers
            <span className="nav-item-badge">{availableDriverCount}</span>
          </button>
          <button
            type="button"
            className={`nav-item ${activePage === "eta" ? "selected" : ""}`}
            onClick={() => setActivePage("eta")}
          >
            <Gauge size={16} />
            ETA Analytics
          </button>
        </nav>

        <div className="sidebar-bottom">
          {token && user ? (
            <div className="account-panel">
              <div className="account-meta">
                <span className="account-label">SIGNED IN</span>
                {user?.role && (
                  <span className="account-role-badge">{user.role}</span>
                )}
              </div>
              <strong>{user?.name || user?.email || "DispatchFlow user"}</strong>
              <button
                type="button"
                className="account-action-button is-danger"
                onClick={handleLogout}
              >
                <LogOut size={13} />
                Sign out
              </button>
            </div>
          ) : (
            <div className="account-panel">
              <div className="account-meta">
                <span className="account-label">ACCESS</span>
                <span className="account-role-badge">Observer</span>
              </div>
              <strong>Read-only mode</strong>
              <button
                type="button"
                className="account-action-button is-primary"
                onClick={() => setShowAuthScreen(true)}
              >
                <LogIn size={13} />
                Sign in to dispatch
              </button>
            </div>
          )}

          <div className="system-footer-line">
            <div className="system-indicator">
              <span
                className={`live-dot ${
                  effectiveConnection === "live"
                    ? ""
                    : effectiveConnection === "offline"
                      ? "is-offline"
                      : "is-connecting"
                }`}
              />
              {connectionLabel}
            </div>
            <span className="engine-version">v1.0</span>
          </div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <div className="eyebrow">OPERATIONS / {activePage.toUpperCase()}</div>
            <div className="topbar-title-row">
              <h2>
                {activePage === "overview"
                  ? "Dispatch overview"
                  : activePage === "deliveries"
                    ? "Deliveries"
                    : activePage === "drivers"
                      ? "Driver fleet"
                      : "ETA analytics"}
              </h2>
              <span
                className={`connection-pill ${
                  effectiveConnection === "live"
                    ? ""
                    : effectiveConnection === "offline"
                      ? "is-offline"
                      : "is-connecting"
                }`}
              >
                <span
                  className={`live-dot ${
                    effectiveConnection === "live"
                      ? ""
                      : effectiveConnection === "offline"
                        ? "is-offline"
                        : "is-connecting"
                  }`}
                />
                {effectiveConnection === "live"
                  ? token
                    ? "Socket live"
                    : "Observer live"
                  : connectionLabel}
              </span>
            </div>
            <p className="subheading">
              {activePage === "overview"
                ? "Real-time queue telemetry, live map routes, and rapid dispatch."
                : activePage === "deliveries"
                  ? "Search, filter, export, and inspect delivery timelines & ML rankings."
                  : activePage === "drivers"
                    ? "Monitor fleet availability, live assignments, and ETA accuracy."
                    : "Evaluate TensorFlow.js ETA predictions against baseline estimates."}
            </p>
          </div>

          <div className="topbar-actions">
            {lastUpdated && (
              <span className="updated-chip">
                {lastUpdated.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}

            {token ? (
              <button
                type="button"
                className="btn mobile-account-btn"
                onClick={handleLogout}
                aria-label="Sign out"
              >
                <LogOut size={15} />
                <span className="btn-label">Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAuthScreen(true)}
              >
                <LogIn size={14} />
                <span className="btn-label">Sign in</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-icon"
              onClick={() =>
                setTheme((current) => (current === "dark" ? "light" : "dark"))
              }
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <button
              type="button"
              className="btn"
              onClick={loadDashboard}
              disabled={refreshing}
            >
              <RefreshCw
                size={14}
                className={refreshing ? "refresh-spinning" : ""}
              />
              <span className="btn-label">
                {refreshing ? "Syncing…" : "Refresh"}
              </span>
            </button>
          </div>
        </header>

        {error && (
          <div className="error-banner" role="alert">
            <AlertTriangle size={16} />
            <span>{error}</span>
            <button
              type="button"
              className="btn error-retry-btn"
              onClick={loadDashboard}
              disabled={refreshing}
            >
              {refreshing ? "Retrying…" : "Retry"}
            </button>
          </div>
        )}

        {activePage === "overview" && (
          <div className="page-stack">
            {/* Compact 4-Card Bento KPI Strip */}
            <section className="stats-grid" aria-label="Key dispatch metrics">
              <article className="stat-card">
                <div className="stat-top">
                  <span>In progress</span>
                  <span className="stat-icon is-live">
                    <Truck size={15} />
                  </span>
                </div>
                <div className="stat-value-row">
                  <strong>{analytics.active}</strong>
                </div>
                <div className="stat-meta">
                  <span>Active workers</span>
                  <span className="stat-sub-pill is-live">
                    {activeDeliveries.length} on road
                  </span>
                </div>
              </article>

              <article className="stat-card">
                <div className="stat-top">
                  <span>Waiting queue</span>
                  <span className="stat-icon is-amber">
                    <Clock3 size={15} />
                  </span>
                </div>
                <div className="stat-value-row">
                  <strong>{analytics.waiting + analytics.delayed}</strong>
                </div>
                <div className="stat-meta">
                  {analytics.delayed > 0 ? (
                    <span className="stat-sub-pill is-amber">
                      {analytics.delayed} delayed
                    </span>
                  ) : (
                    <span>No delayed jobs</span>
                  )}
                  {analytics.failed > 0 && (
                    <span className="stat-sub-pill is-danger">
                      {analytics.failed} failed
                    </span>
                  )}
                </div>
              </article>

              <article className="stat-card">
                <div className="stat-top">
                  <span>Success rate</span>
                  <span className="stat-icon is-ml">
                    <Gauge size={15} />
                  </span>
                </div>
                <div className="stat-value-row">
                  <strong>{analytics.successRate}%</strong>
                </div>
                <div className="stat-meta">
                  <span>{analytics.completed} completed</span>
                  <span className="stat-sub-pill">{totalDeliveryCount} total</span>
                </div>
              </article>

              <article className="stat-card">
                <div className="stat-top">
                  <span>Avg processing</span>
                  <span className="stat-icon">
                    <Timer size={15} />
                  </span>
                </div>
                <div className="stat-value-row">
                  <strong>
                    {formatDuration(analytics.averageProcessingTimeMs)}
                  </strong>
                </div>
                <div className="stat-meta">
                  <span>Worker execution</span>
                  <span className="stat-sub-pill">
                    {availableDriverCount}/{drivers.length} ready
                  </span>
                </div>
              </article>
            </section>

            {/* Primary Split Console: Live Map + Tabbed Operations Rail */}
            <section className="ops-split">
              <DispatchMap
                deliveries={deliveries}
                drivers={drivers}
                trackingPositions={trackingPositions}
                theme={theme}
                selectedDeliveryId={mapSelectedId}
                onSelectDelivery={(id) => setMapSelectedId(id)}
                onInspectDelivery={(id) => openDeliveryDetails(id)}
              />

              <aside className="dispatch-rail" aria-label="Operations rail">
                <div className="rail-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={railTab === "active"}
                    className={`rail-tab ${railTab === "active" ? "is-active" : ""}`}
                    onClick={() => setRailTab("active")}
                  >
                    Active
                    <span className="rail-tab-count">
                      {activeDeliveries.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={railTab === "dispatch"}
                    className={`rail-tab ${railTab === "dispatch" ? "is-active" : ""}`}
                    onClick={() => setRailTab("dispatch")}
                  >
                    Dispatch
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={railTab === "drivers"}
                    className={`rail-tab ${railTab === "drivers" ? "is-active" : ""}`}
                    onClick={() => setRailTab("drivers")}
                  >
                    Drivers
                    <span className="rail-tab-count">{drivers.length}</span>
                  </button>
                </div>

                <div className="rail-body">
                  {railTab === "active" && (
                    <>
                      <div className="rail-section-label">
                        <span>Live routes</span>
                        <span>Click to focus</span>
                      </div>

                      {activeDeliveries.length === 0 ? (
                        <div className="rail-empty">
                          <Truck size={20} />
                          <span>No active deliveries right now.</span>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => setRailTab("dispatch")}
                          >
                            <Plus size={13} />
                            Dispatch a job
                          </button>
                        </div>
                      ) : (
                        activeDeliveries.map((delivery) => {
                          const selected =
                            String(mapSelectedId) === String(delivery.id);
                          const driver = drivers.find(
                            (item) =>
                              Number(item.id) === Number(delivery.driver_id)
                          );
                          return (
                            <button
                              type="button"
                              key={delivery.id}
                              className={`rail-delivery-item ${
                                selected ? "is-selected" : ""
                              }`}
                              onClick={() => setMapSelectedId(String(delivery.id))}
                            >
                              <div className="rail-item-top">
                                <span className="job-id">#{delivery.id}</span>
                                <span
                                  className={`status-badge ${String(
                                    delivery.status || ""
                                  ).toLowerCase()}`}
                                >
                                  {formatStatus(delivery.status)}
                                </span>
                              </div>
                              <div className="rail-item-route">
                                <span>{delivery.pickup}</span>
                                <ArrowRight size={12} />
                                <span>{delivery.dropoff}</span>
                              </div>
                              <div className="rail-item-footer">
                                <span>
                                  {driver?.name || "Awaiting assignment"}
                                </span>
                                <span
                                  className={`priority ${delivery.priority}`}
                                >
                                  {delivery.priority}
                                </span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </>
                  )}

                  {railTab === "dispatch" &&
                    (isAuthorizedDispatcher ? (
                      <CreateDelivery
                        onCreated={async (jobId) => {
                          await loadDashboard();
                          if (jobId) setMapSelectedId(String(jobId));
                          setRailTab("active");
                        }}
                        token={token}
                        onUnauthorized={handleSessionExpired}
                        onNotify={notify}
                      />
                    ) : (
                      <div className="readonly-rail-card">
                        <div className="public-readonly-badge">
                          <Lock size={12} />
                          {token ? "RESTRICTED ROLE" : "READ-ONLY MODE"}
                        </div>
                        <h4>Dispatch new delivery</h4>
                        <p>
                          {token
                            ? "Your current role does not have permission to create deliveries."
                            : "Explore live queue metrics, active routes, and ML rankings. Sign in as an Admin or Operator to dispatch jobs."}
                        </p>
                        {!token && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => setShowAuthScreen(true)}
                          >
                            <LogIn size={14} />
                            Sign in to dispatch
                          </button>
                        )}
                      </div>
                    ))}

                  {railTab === "drivers" && (
                    <>
                      <div className="rail-section-label">
                        <span>Fleet personnel</span>
                        <span>{availableDriverCount} ready</span>
                      </div>

                      {drivers.length === 0 ? (
                        <div className="rail-empty">
                          <Bike size={20} />
                          <span>No drivers returned by API.</span>
                        </div>
                      ) : (
                        drivers.map((driver) => {
                          const driverStatus = String(
                            driver.status || ""
                          ).toLowerCase();
                          return (
                            <div className="driver-row" key={driver.id}>
                              <div className={`driver-avatar ${driverStatus}`}>
                                {getInitials(driver.name)}
                              </div>
                              <div className="driver-info">
                                <strong>{driver.name}</strong>
                                <span>{driver.location}</span>
                              </div>
                              <div className="driver-right">
                                <span
                                  className={`driver-status ${driverStatus}`}
                                >
                                  {driverStatus}
                                </span>
                                <small>{driver.deliveriesCompleted} done</small>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </>
                  )}
                </div>
              </aside>
            </section>

            {/* Full-Width Recent Deliveries Table */}
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Recent deliveries</h3>
                  <p>Click any job to focus its route and open timeline & ML details.</p>
                </div>
                <div className="panel-heading-actions">
                  <span className="count-pill">{deliveries.length} loaded</span>
                  <button
                    type="button"
                    className="link-action"
                    onClick={() => setActivePage("deliveries")}
                  >
                    View all
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="skeleton-stack">
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                </div>
              ) : deliveries.length === 0 ? (
                <p className="empty-state">No delivery jobs yet.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>JOB</th>
                        <th>ROUTE</th>
                        <th>PRIORITY</th>
                        <th>STATUS</th>
                        <th>CREATED</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {deliveries
                        .slice()
                        .reverse()
                        .slice(0, 8)
                        .map((delivery) => {
                          const isSelected =
                            String(mapSelectedId) === String(delivery.id);
                          return (
                            <tr
                              key={delivery.id}
                              className={`delivery-table-row ${
                                isSelected ? "is-selected" : ""
                              }`}
                              onClick={() => openDeliveryDetails(delivery.id)}
                              tabIndex={0}
                              onKeyDown={(event) => {
                                if (
                                  event.key === "Enter" ||
                                  event.key === " "
                                ) {
                                  event.preventDefault();
                                  openDeliveryDetails(delivery.id);
                                }
                              }}
                              aria-label={`Inspect delivery ${delivery.id}`}
                            >
                              <td className="job-id">#{delivery.id}</td>
                              <td>
                                <span className="route-inline">
                                  {delivery.pickup}
                                  <ArrowRight size={13} />
                                  <span>{delivery.dropoff}</span>
                                </span>
                              </td>
                              <td>
                                <span className={`priority ${delivery.priority}`}>
                                  {delivery.priority}
                                </span>
                              </td>
                              <td>
                                <span
                                  className={`status-badge ${String(
                                    delivery.status || ""
                                  ).toLowerCase()}`}
                                >
                                  {formatStatus(delivery.status)}
                                </span>
                              </td>
                              <td className="time-cell">
                                {formatTime(
                                  delivery.createdAt || delivery.created_at
                                )}
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <span className="row-action-hint">
                                  Inspect
                                  <ChevronRight size={13} />
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          </div>
        )}

        {activePage === "deliveries" && (
          <section className="page-stack">
            <article className="panel">
              <div className="panel-heading">
                <div>
                  <h3>All deliveries</h3>
                  <p>Filter history, export CSV, or open the ML inspector drawer.</p>
                </div>
                <span className="count-pill">{filteredDeliveryCount} jobs</span>
              </div>

              <div className="delivery-toolbar">
                <div className="search-box">
                  <Search size={14} />
                  <input
                    type="search"
                    className="delivery-search-input"
                    placeholder="Search job ID, pickup, or drop-off…"
                    aria-label="Search deliveries"
                    value={deliverySearch}
                    onChange={(event) => {
                      setDeliverySearch(event.target.value);
                      setCurrentPage(1);
                    }}
                  />
                </div>

                <select
                  className="delivery-filter-select"
                  aria-label="Filter by status"
                  value={deliveryStatusFilter}
                  onChange={(event) => {
                    setDeliveryStatusFilter(event.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="assigned">Assigned</option>
                  <option value="picked_up">Picked up</option>
                  <option value="in_transit">In transit</option>
                  <option value="delivered">Delivered</option>
                  <option value="failed">Failed</option>
                </select>

                <select
                  className="delivery-filter-select"
                  aria-label="Filter by priority"
                  value={deliveryPriorityFilter}
                  onChange={(event) => {
                    setDeliveryPriorityFilter(event.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="">All priorities</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="low">Low</option>
                </select>

                <input
                  type="date"
                  className="delivery-filter-select"
                  aria-label="Filter from date"
                  title="Start date"
                  value={deliveryStartDate}
                  max={deliveryEndDate || undefined}
                  onChange={(event) => {
                    setDeliveryStartDate(event.target.value);
                    setCurrentPage(1);
                  }}
                />

                <input
                  type="date"
                  className="delivery-filter-select"
                  aria-label="Filter until date"
                  title="End date"
                  value={deliveryEndDate}
                  min={deliveryStartDate || undefined}
                  onChange={(event) => {
                    setDeliveryEndDate(event.target.value);
                    setCurrentPage(1);
                  }}
                />

                <div className="delivery-toolbar-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={!hasFilters}
                    onClick={() => {
                      setDeliverySearch("");
                      setDeliveryStatusFilter("");
                      setDeliveryPriorityFilter("");
                      setDeliveryStartDate("");
                      setDeliveryEndDate("");
                      setCurrentPage(1);
                    }}
                  >
                    Clear
                  </button>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={exportFilteredDeliveries}
                    disabled={loading || filteredDeliveryCount === 0}
                  >
                    <Download size={14} />
                    Export ({filteredDeliveryCount})
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="skeleton-stack">
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                  <div className="skeleton-row" />
                </div>
              ) : paginatedDeliveries.length === 0 ? (
                <p className="empty-state">
                  No deliveries match your search or filters.
                </p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>JOB</th>
                        <th>ROUTE</th>
                        <th>PRIORITY</th>
                        <th>STATUS</th>
                        <th>CREATED</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedDeliveries.map((delivery) => {
                        const isSelected =
                          String(mapSelectedId) === String(delivery.id);
                        return (
                          <tr
                            key={delivery.id}
                            className={`delivery-table-row ${
                              isSelected ? "is-selected" : ""
                            }`}
                            onClick={() => openDeliveryDetails(delivery.id)}
                            tabIndex={0}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                openDeliveryDetails(delivery.id);
                              }
                            }}
                            aria-label={`Inspect delivery ${delivery.id}`}
                          >
                            <td className="job-id">#{delivery.id}</td>
                            <td>
                              <span className="route-inline">
                                {delivery.pickup}
                                <ArrowRight size={13} />
                                <span>{delivery.dropoff}</span>
                              </span>
                            </td>
                            <td>
                              <span className={`priority ${delivery.priority}`}>
                                {delivery.priority}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`status-badge ${String(
                                  delivery.status || ""
                                ).toLowerCase()}`}
                              >
                                {formatStatus(delivery.status)}
                              </span>
                            </td>
                            <td className="time-cell">
                              {formatTime(
                                delivery.createdAt || delivery.created_at
                              )}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <span className="row-action-hint">
                                Inspect
                                <ChevronRight size={13} />
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="delivery-pagination">
                <span className="delivery-results-count">
                  {filteredDeliveryCount === 0
                    ? "No results"
                    : `Showing ${(currentPage - 1) * pageLimit + 1}–${Math.min(
                        currentPage * pageLimit,
                        filteredDeliveryCount
                      )} of ${filteredDeliveryCount}`}
                </span>

                <div className="delivery-pagination-actions">
                  <button
                    type="button"
                    className="btn"
                    disabled={currentPage <= 1 || loading}
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                  >
                    Previous
                  </button>

                  <span className="delivery-page-number">
                    Page {currentPage} / {Math.max(totalPages, 1)}
                  </span>

                  <button
                    type="button"
                    className="btn"
                    disabled={
                      totalPages === 0 || currentPage >= totalPages || loading
                    }
                    onClick={() => setCurrentPage((page) => page + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </article>
          </section>
        )}

        {activePage === "drivers" && (
          <section className="page-stack">
            <div className="stats-grid stats-grid-3">
              <article className="stat-card">
                <div className="stat-top">
                  <span>Total fleet</span>
                  <span className="stat-icon">
                    <Bike size={15} />
                  </span>
                </div>
                <strong>{drivers.length}</strong>
                <div className="stat-meta">Registered operators</div>
              </article>

              <article className="stat-card">
                <div className="stat-top">
                  <span>Available now</span>
                  <span className="stat-icon is-live">
                    <CheckCircle2 size={15} />
                  </span>
                </div>
                <strong>{availableDriverCount}</strong>
                <div className="stat-meta">Ready for immediate assignment</div>
              </article>

              <article className="stat-card">
                <div className="stat-top">
                  <span>On active job</span>
                  <span className="stat-icon is-amber">
                    <Truck size={15} />
                  </span>
                </div>
                <strong>{drivers.length - availableDriverCount}</strong>
                <div className="stat-meta">Currently executing deliveries</div>
              </article>
            </div>

            {drivers.length === 0 && !loading ? (
              <article className="panel">
                <p className="empty-state">No drivers returned by the API.</p>
              </article>
            ) : (
              <div className="drivers-card-grid">
                {drivers.map((driver) => {
                  const driverStatus = String(
                    driver.status || "unknown"
                  ).toLowerCase();
                  const activeJob = deliveries.find(
                    (delivery) =>
                      Number(delivery.driver_id) === Number(driver.id) &&
                      ACTIVE_STATUSES.includes(
                        String(delivery.status || "").toLowerCase()
                      )
                  );
                  const etaMae =
                    driverEtaMap[String(driver.name || "").toLowerCase()];

                  return (
                    <article className="driver-fleet-card" key={driver.id}>
                      <div className="driver-fleet-card-top">
                        <div className={`driver-fleet-avatar ${driverStatus}`}>
                          {getInitials(driver.name)}
                        </div>
                        <div className="driver-fleet-title">
                          <strong>{driver.name}</strong>
                          <span>
                            <MapPin size={12} />
                            {driver.location || "Location unavailable"}
                          </span>
                        </div>
                        <span className={`driver-status ${driverStatus}`}>
                          {driverStatus}
                        </span>
                      </div>

                      <div className="driver-fleet-stats">
                        <div className="driver-fleet-stat">
                          <span>Completed</span>
                          <strong>{driver.deliveriesCompleted ?? 0}</strong>
                        </div>
                        <div className="driver-fleet-stat">
                          <span>ML ETA MAE</span>
                          <strong>
                            {etaMae != null ? `${etaMae.toFixed(1)}s` : "—"}
                          </strong>
                        </div>
                      </div>

                      {activeJob ? (
                        <button
                          type="button"
                          className="driver-active-job-btn"
                          onClick={() => focusDeliveryOnMap(activeJob.id)}
                        >
                          <span>
                            Active: #{activeJob.id} ·{" "}
                            {formatStatus(activeJob.status)}
                          </span>
                          <ChevronRight size={14} />
                        </button>
                      ) : (
                        <div className="driver-idle-note">
                          Stationed at {driver.location || "hub"}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activePage === "eta" && (
          <EtaAnalytics token={token} onUnauthorized={handleSessionExpired} />
        )}

        <footer>
          <span>DispatchFlow · Queue-based dispatch operations</span>
          <span>React · Express · BullMQ · TensorFlow.js</span>
        </footer>
      </section>

      <DeliveryDetailsDrawer
        isOpen={drawerOpen}
        delivery={selectedDelivery}
        loading={detailLoading}
        error={detailError}
        onClose={closeDrawer}
        onFocusMap={focusDeliveryOnMap}
      />

      {toast && (
        <div
          role="status"
          className={`toast ${
            toast.tone === "success"
              ? "is-success"
              : toast.tone === "error"
                ? "is-error"
                : ""
          }`}
        >
          {toast.tone === "error" ? (
            <AlertTriangle size={15} />
          ) : (
            <CheckCircle2 size={15} style={{ color: "var(--live-text)" }} />
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </main>
  );
}

export default App;
