
import DispatchMap from "./dispatchMap.jsx";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import {
  Activity,
  Bike,
  CheckCircle2,
  Clock3,
  Package,
  RefreshCw,
  Truck,
  AlertTriangle,
  Gauge,
  Timer,
  MapPin,
  ArrowRight,
  X,
  UserRound,
  CalendarClock,
  Sun,
  Moon,
  LogIn,
  Lock,
  ArrowLeft,
} from "lucide-react";
import "./App.css";
import locationConfig from "../../shared/locations.json";

const API = import.meta.env.VITE_API_URL || "https://dispatchflow-as2e.onrender.com";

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
  const labels = {
    waiting: "Waiting",
    active: "In progress",
    completed: "Completed",
    failed: "Failed",
    delayed: "Retry scheduled",
    "waiting-children": "Waiting",
  };

  return labels[status] || status || "Unknown";
}

function getProgress(delivery) {
  if (!delivery) return 0;

  if (["completed", "delivered"].includes(delivery.status)) {
    return 100;
  }

  const progressValue =
    delivery.progress && typeof delivery.progress === "object"
      ? delivery.progress.percentage
      : delivery.progress;

  const progress = Number(progressValue);

  return Number.isFinite(progress)
    ? Math.min(100, Math.max(0, progress))
    : 0;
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

function AuthScreen({ onAuthenticated, onClose, initialMessage = "", theme = "dark" }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
          <Truck size={28} />
          <h1>DispatchFlow</h1>
          <p>Delivery Operations Platform</p>
        </div>

        <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
        <p className="auth-description">
          {mode === "login"
            ? "Sign in with an Admin or Operator account to manage deliveries."
            : "Register an operator account to dispatch deliveries."}
        </p>

        {mode === "register" && (
          <input
            type="text"
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        )}

        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
        />

        {message && <p className="auth-error">{message}</p>}

        <button type="submit" disabled={submitting}>
          {submitting
            ? "Please wait..."
            : mode === "login"
              ? "Sign In"
              : "Create Account"}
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
            {mode === "login" ? "Register" : "Sign In"}
          </button>
        </p>

        {onClose && (
          <button
            type="button"
            className="auth-back-button"
            onClick={onClose}
          >
            <ArrowLeft size={15} />
            Back to public dashboard
          </button>
        )}
      </form>
    </main>
  );
}

function CreateDelivery({ onCreated, token, onUnauthorized }) {
  const [pickup, setPickup] = useState("VIT-AP Campus");
  const [dropoff, setDropoff] = useState("Namburu");
  const [priority, setPriority] = useState("normal");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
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

      setMessage(`Delivery #${data.jobId} added successfully!`);
      setDropoff("Namburu");
      await onCreated();
    } catch (error) {
      setIsError(true);
      setMessage(error.message || "Could not connect to the backend.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel create-delivery-panel">
      <div className="panel-heading">
        <div>
          <h3>Create a delivery</h3>
          <p>Add a job to the dispatch queue</p>
        </div>
      </div>

      <form className="delivery-form" onSubmit={handleSubmit}>
        <label>
          Pickup location
          <select
            value={pickup}
            onChange={(event) => setPickup(event.target.value)}
            required
          >
            {locationConfig.locations.map((location) => (
              <option key={location.name} value={location.name}>
                {location.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Drop-off location
          <select
            value={dropoff}
            onChange={(event) => setDropoff(event.target.value)}
            required
          >
            {locationConfig.locations.map((location) => (
              <option key={location.name} value={location.name}>
                {location.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Priority
          <select
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </label>

        <button
          type="submit"
          className="refresh-button"
          disabled={submitting}
        >
          {submitting ? "Creating..." : "Create delivery"}
        </button>
      </form>

      {message && (
        <p role="status" className={isError ? "form-error" : "form-success"}>
          {message}
        </p>
      )}
    </section>
  );
}

function DeliveryDetails({
  delivery,
  loading,
  error,
  onClose,
}) {
  if (loading) {
    return (
      <article className="panel delivery-details-panel">
        <div className="details-empty">
          <RefreshCw size={22} className="details-loading-icon" />
          <h3>Loading delivery</h3>
          <p>Fetching the latest job information…</p>
        </div>
      </article>
    );
  }

  if (error) {
    return (
      <article className="panel delivery-details-panel">
        <div className="details-heading">
          <div>
            <span className="details-eyebrow">JOB INFORMATION</span>
            <h3>Unable to load</h3>
          </div>
          <button
            type="button"
            className="details-close-button"
            onClick={onClose}
            aria-label="Close delivery details"
          >
            <X size={17} />
          </button>
        </div>
        <p className="details-error">{error}</p>
      </article>
    );
  }

  if (!delivery) {
    return (
      <article className="panel delivery-details-panel">
        <div className="details-empty">
          <div className="details-empty-icon">
            <Package size={23} />
          </div>
          <span className="details-eyebrow">QUICK VIEW</span>
          <h3>Delivery details</h3>
          <p>
            Select a job from the table to see its route, status,
            progress and driver information.
          </p>
          <div className="details-hint">
            <ArrowRight size={14} />
            Choose any delivery
          </div>
        </div>
      </article>
    );
  }

  const progress = getProgress(delivery);
  const status = formatStatus(delivery.status);
  const driverName =
    delivery.result?.driverName ||
    delivery.result?.driver?.name ||
    delivery.progress?.driverRecommendations?.[0]?.driverName ||
    "Not assigned yet";

  const driverRecommendations =
    delivery.result?.driverRecommendations ||
    delivery.progress?.driverRecommendations ||
    [];

  const timeline = delivery.timeline || {};

  const currentStageRank = {
    pending: 0,
    waiting: 0,
    assigned: 1,
    picked_up: 2,
    in_transit: 3,
    delivered: 4,
    completed: 4,
  }[delivery.status] ?? 0;

  const timelineStages = [
    { label: "Driver assigned", timestamp: timeline.assignedAt, rank: 1 },
    { label: "Order picked up", timestamp: timeline.pickedUpAt, rank: 2 },
    { label: "In transit", timestamp: timeline.inTransitAt, rank: 3 },
    { label: "Delivered", timestamp: timeline.deliveredAt, rank: 4 },
  ];

  return (
    <article className="panel delivery-details-panel">
      <div className="details-heading">
        <div>
          <span className="details-eyebrow">DELIVERY QUICK VIEW</span>
          <h3>Job #{delivery.id}</h3>
        </div>

        <button
          type="button"
          className="details-close-button"
          onClick={onClose}
          aria-label="Close delivery details"
        >
          <X size={17} />
        </button>
      </div>

      <div className="details-status-line">
        <span
          className={`status-badge ${delivery.status}`}
        >
          {status}
        </span>
        <span className={`priority ${delivery.priority}`}>
          {delivery.priority || "normal"} priority
        </span>
      </div>

      <div className="delivery-timeline">
        <div className="delivery-timeline-heading">
          <h4>Delivery timeline</h4>
          <span>LIVE TRACKING</span>
        </div>

        <div className="delivery-timeline-list">
          {timelineStages.map((stage) => {
            const completed =
              Boolean(stage.timestamp) ||
              currentStageRank > stage.rank;

            const active =
              !completed &&
              currentStageRank === stage.rank;

            return (
              <div
                className={`delivery-timeline-item ${
                  completed ? "is-completed" : active ? "is-active" : ""
                }`}
                key={stage.rank}
              >
                <div className="delivery-timeline-marker">
                  {completed ? <CheckCircle2 size={16} /> : null}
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
            <UserRound size={16} />
          </div>
          <div>
            <span>Assigned driver</span>
            <strong>{driverName}</strong>
          </div>
        </div>

        <div className="details-info-row">
          <div className="details-info-icon">
            <CalendarClock size={16} />
          </div>
          <div>
            <span>Created</span>
            <strong>{formatTime(delivery.createdAt || delivery.created_at)}</strong>
          </div>
        </div>

        {delivery.result?.completedAt && (
          <div className="details-info-row">
            <div className="details-info-icon">
              <CheckCircle2 size={16} />
            </div>
            <div>
              <span>Completed at</span>
              <strong>{formatTime(delivery.result.completedAt)}</strong>
            </div>
          </div>
        )}
      </div>

      {driverRecommendations.length > 0 && (
        <div className="smart-recommendation-panel">
          <div className="smart-recommendation-heading">
            <div>
              <span className="details-eyebrow">ML-POWERED SELECTION</span>
              <h4>Smart driver recommendation</h4>
            </div>
            <span className="smart-recommendation-count">
              {driverRecommendations.length} candidates
            </span>
          </div>

          <div className="smart-recommendation-list">
            {driverRecommendations.map((candidate) => (
              <div
                className={`smart-recommendation-item ${
                  candidate.rank === 1 ? "is-recommended" : ""
                }`}
                key={candidate.driverId}
              >
                <div className="smart-recommendation-rank">
                  {candidate.rank === 1 ? "★" : `#${candidate.rank}`}
                </div>

                <div className="smart-recommendation-driver">
                  <strong>{candidate.driverName}</strong>
                  <span>
                    {candidate.rank === 1
                      ? "Lowest predicted ETA"
                      : `${Number(candidate.differenceFromBestSeconds / 60).toFixed(1)} min slower`}
                  </span>
                </div>

                <div className="smart-recommendation-eta">
                  <strong>
                    {Number(candidate.predictedEtaMinutes).toFixed(1)} min
                  </strong>
                  {candidate.rank === 1 && (
                    <span>Recommended</span>
                  )}
                </div>

                <div className="smart-driver-factors">
                  <div className="smart-driver-factors-heading">
                    <strong>Why this ranking?</strong>
                    <span>ETA model inputs</span>
                  </div>

                  <div className="smart-driver-factor-grid">
                    <div>
                      <span>Average speed</span>
                      <strong>{Number(candidate.avgSpeedKmph).toFixed(1)} km/h</strong>
                    </div>
                    <div>
                      <span>Pickup delay</span>
                      <strong>{Number(candidate.pickupDelaySeconds).toFixed(0)} sec</strong>
                    </div>
                    <div>
                      <span>Driver → pickup</span>
                      <strong>{Number(candidate.driverToPickupKm).toFixed(2)} km</strong>
                    </div>
                    <div>
                      <span>Pickup → destination</span>
                      <strong>{Number(candidate.pickupToDropoffKm).toFixed(2)} km</strong>
                    </div>
                    <div>
                      <span>Traffic multiplier</span>
                      <strong>{Number(candidate.trafficMultiplier).toFixed(2)}×</strong>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="smart-recommendation-note">
            Ranked by predicted ETA among available drivers using the same
            traffic assumption. Predictions are estimates, not guaranteed
            arrival times.
          </p>
        </div>
      )}

      {delivery.failedReason && (
        <div className="details-failure">
          <AlertTriangle size={16} />
          <div>
            <strong>Failure reason</strong>
            <p>{delivery.failedReason}</p>
          </div>
        </div>
      )}
    </article>
  );
}


function EtaAnalytics({ token, onUnauthorized }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  async function loadAnalytics() {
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
  }

  useEffect(() => {
    loadAnalytics();
  }, [token]);

  const analytics = data?.analytics;
  const ml = analytics?.mlModel;
  const baseline = analytics?.formulaBaseline;
  const comparisons = data?.comparisons || [];
  const driverStats = Object.values(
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

  const errorRankedRows = [...comparisons].sort(
    (a, b) =>
      (Number(a.mlAbsoluteErrorSeconds) || 0) -
      (Number(b.mlAbsoluteErrorSeconds) || 0)
  );

  const mostAccurateDelivery = errorRankedRows[0] || null;
  const leastAccurateDelivery =
    errorRankedRows[errorRankedRows.length - 1] || null;

  const errorBuckets = [
    {
      label: "0–30 seconds",
      count: comparisons.filter(
        (row) => Number(row.mlAbsoluteErrorSeconds) <= 30
      ).length,
    },
    {
      label: "31–60 seconds",
      count: comparisons.filter(
        (row) =>
          Number(row.mlAbsoluteErrorSeconds) > 30 &&
          Number(row.mlAbsoluteErrorSeconds) <= 60
      ).length,
    },
    {
      label: "61–120 seconds",
      count: comparisons.filter(
        (row) =>
          Number(row.mlAbsoluteErrorSeconds) > 60 &&
          Number(row.mlAbsoluteErrorSeconds) <= 120
      ).length,
    },
    {
      label: "Above 120 seconds",
      count: comparisons.filter(
        (row) => Number(row.mlAbsoluteErrorSeconds) > 120
      ).length,
    },
  ];

  const maxDeliveryError = Math.max(
    1,
    ...comparisons.flatMap((row) => [
      Number(row.mlAbsoluteErrorSeconds) || 0,
      Number(row.baselineAbsoluteErrorSeconds) || 0,
    ])
  );


  const chartRows = [...comparisons].sort(
    (a, b) => Number(a.deliveryId) - Number(b.deliveryId)
  );

  const chartValues = chartRows.flatMap((row) => [
    Number(row.predictedEtaSeconds) || 0,
    Number(row.simulatedEtaSeconds) || 0,
  ]);

  const chartMin = chartValues.length
    ? Math.max(0, Math.floor(Math.min(...chartValues) * 0.9 / 100) * 100)
    : 0;

  const chartMax = chartValues.length
    ? Math.ceil(Math.max(...chartValues) * 1.1 / 100) * 100
    : 1;

  const chartX = (index) => {
    const left = 62;
    const right = 22;
    const plotWidth = 760 - left - right;
    return chartRows.length <= 1
      ? left + plotWidth / 2
      : left + (index / (chartRows.length - 1)) * plotWidth;
  };

  const chartY = (value) => {
    const top = 22;
    const bottom = 48;
    const plotHeight = 300 - top - bottom;
    return top + ((chartMax - value) / (chartMax - chartMin)) * plotHeight;
  };

  const mlChartPoints = chartRows
    .map((row, index) =>
      `${chartX(index)},${chartY(Number(row.predictedEtaSeconds) || 0)}`
    )
    .join(" ");

  const simulatedChartPoints = chartRows
    .map((row, index) =>
      `${chartX(index)},${chartY(Number(row.simulatedEtaSeconds) || 0)}`
    )
    .join(" ");


  const formatSeconds = (value) =>
    value == null ? "—" : `${Number(value).toFixed(2)}s`;

  const maxMae = Math.max(
    Number(ml?.maeSeconds) || 0,
    Number(baseline?.maeSeconds) || 0,
    1
  );

  function errorLabel(value) {
    if (value > 0) return "Underestimated";
    if (value < 0) return "Overestimated";
    return "Exact";
  }

  return (
    <section className="eta-analytics-page">
      <div className="eta-page-heading">
        <div>
          <h3>ETA model performance</h3>
          <p>Compare TensorFlow.js predictions against the formula baseline.</p>
        </div>

        <button
          type="button"
          className="refresh-button"
          onClick={loadAnalytics}
          disabled={refreshing}
        >
          <Activity size={16} />
          {refreshing ? "Refreshing..." : "Refresh analytics"}
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading ? (
        <article className="panel eta-empty-state">
          Loading ETA performance data...
        </article>
      ) : !data ? (
        <article className="panel eta-empty-state">
          No analytics data could be loaded. Try refreshing.
        </article>
      ) : (
        <>
          <div className="eta-data-notice">
            <strong>Evaluation dataset</strong>
            <span>
              {analytics.evaluatedDeliveries} evaluated deliveries.
              Results use simulated delivery durations, not real-world
              measured delivery times.
            </span>
          </div>

          <div className="eta-metric-grid">
            <article className="eta-metric-card">
              <span>ML model MAE</span>
              <strong>{formatSeconds(ml?.maeSeconds)}</strong>
              <small>Mean absolute error</small>
            </article>

            <article className="eta-metric-card">
              <span>Formula baseline MAE</span>
              <strong>{formatSeconds(baseline?.maeSeconds)}</strong>
              <small>Mean absolute error</small>
            </article>

            <article className="eta-metric-card">
              <span>ML model RMSE</span>
              <strong>{formatSeconds(ml?.rmseSeconds)}</strong>
              <small>Root mean squared error</small>
            </article>

            <article className="eta-metric-card">
              <span>MAE improvement</span>
              <strong>
                {analytics.maeImprovementPercentage == null
                  ? "—"
                  : `${analytics.maeImprovementPercentage}%`}
              </strong>
              <small>ML compared with formula baseline</small>
            </article>
          </div>

          <article className="panel eta-comparison-panel">
            <div className="panel-heading">
              <div>
                <h3>Prediction error comparison</h3>
                <p>Lower MAE indicates a smaller average prediction error.</p>
              </div>
            </div>

            <div className="eta-bars">
              <div className="eta-bar-row">
                <div className="eta-bar-label">
                  <strong>TensorFlow.js model</strong>
                  <span>{formatSeconds(ml?.maeSeconds)}</span>
                </div>
                <div className="eta-bar-track">
                  <div
                    className="eta-bar-fill eta-ml-bar"
                    style={{
                      width: `${Math.max(
                        2,
                        ((Number(ml?.maeSeconds) || 0) / maxMae) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="eta-bar-row">
                <div className="eta-bar-label">
                  <strong>Formula baseline</strong>
                  <span>{formatSeconds(baseline?.maeSeconds)}</span>
                </div>
                <div className="eta-bar-track">
                  <div
                    className="eta-bar-fill eta-baseline-bar"
                    style={{
                      width: `${Math.max(
                        2,
                        ((Number(baseline?.maeSeconds) || 0) / maxMae) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="eta-secondary-metrics">
              <div>
                <span>ML average signed error</span>
                <strong>{formatSeconds(ml?.averageSignedErrorSeconds)}</strong>
              </div>
              <div>
                <span>Baseline average signed error</span>
                <strong>
                  {formatSeconds(baseline?.averageSignedErrorSeconds)}
                </strong>
              </div>
            </div>
          </article>

          <article className="panel eta-trend-chart">
            <div className="panel-heading">
              <div>
                <h3>Prediction vs simulated ETA</h3>
                <p>Compare the model's predicted duration with each simulated delivery.</p>
              </div>
              <span className="count-pill">{chartRows.length} deliveries</span>
            </div>

            {chartRows.length === 0 ? (
              <p className="empty-state">Complete deliveries to see the ETA trend.</p>
            ) : (
              <>
                <div className="eta-chart-legend">
                  <span><i className="eta-legend-dot eta-legend-ml" /> ML predicted ETA</span>
                  <span><i className="eta-legend-dot eta-legend-simulated" /> Simulated duration</span>
                </div>

                <div className="eta-chart-scroll">
                  <svg
                    className="eta-line-chart"
                    viewBox="0 0 760 300"
                    role="img"
                    aria-label="Line chart comparing machine learning predicted ETA and simulated delivery duration"
                  >
                    {[0, 1, 2, 3, 4].map((tick) => {
                      const value = chartMin + ((chartMax - chartMin) * tick) / 4;
                      const y = chartY(value);

                      return (
                        <g key={tick}>
                          <line
                            x1="62"
                            y1={y}
                            x2="738"
                            y2={y}
                            className="eta-chart-gridline"
                          />
                          <text
                            x="52"
                            y={y + 4}
                            textAnchor="end"
                            className="eta-chart-axis-label"
                          >
                            {Math.round(value).toLocaleString()}
                          </text>
                        </g>
                      );
                    })}

                    <polyline
                      points={mlChartPoints}
                      className="eta-chart-line eta-chart-ml"
                    />
                    <polyline
                      points={simulatedChartPoints}
                      className="eta-chart-line eta-chart-simulated"
                    />

                    {chartRows.map((row, index) => (
                      <g key={row.deliveryId}>
                        <circle
                          cx={chartX(index)}
                          cy={chartY(Number(row.predictedEtaSeconds) || 0)}
                          r="5"
                          className="eta-chart-point eta-chart-ml-point"
                        >
                          <title>
                            {`Delivery #${row.deliveryId} ML ETA: ${row.predictedEtaSeconds}s`}
                          </title>
                        </circle>

                        <circle
                          cx={chartX(index)}
                          cy={chartY(Number(row.simulatedEtaSeconds) || 0)}
                          r="5"
                          className="eta-chart-point eta-chart-simulated-point"
                        >
                          <title>
                            {`Delivery #${row.deliveryId} simulated: ${row.simulatedEtaSeconds}s`}
                          </title>
                        </circle>

                        <text
                          x={chartX(index)}
                          y="276"
                          textAnchor="middle"
                          className="eta-chart-axis-label"
                        >
                          #{row.deliveryId}
                        </text>
                      </g>
                    ))}

                    <text
                      x="400"
                      y="296"
                      textAnchor="middle"
                      className="eta-chart-axis-label"
                    >
                      Delivery ID
                    </text>
                  </svg>
                </div>
                <p className="eta-chart-caption">
                  Values are in seconds. Hover over a plotted point to inspect its ETA.
                </p>
              </>
            )}
          </article>

          <article className="panel eta-driver-performance">
            <div className="panel-heading">
              <div>
                <h3>Driver-wise ETA performance</h3>
                <p>Average absolute prediction error grouped by assigned driver.</p>
              </div>
              <span className="count-pill">{driverStats.length} drivers</span>
            </div>

            {driverStats.length === 0 ? (
              <p className="empty-state">
                No driver performance data is available yet.
              </p>
            ) : (
              <div className="eta-driver-grid">
                {driverStats.map((driver) => (
                  <div className="eta-driver-card" key={driver.name}>
                    <div className="eta-driver-card-heading">
                      <div>
                        <strong>{driver.name}</strong>
                        <span>
                          {driver.deliveries} evaluated{" "}
                          {driver.deliveries === 1 ? "delivery" : "deliveries"}
                        </span>
                      </div>
                      <span className="eta-driver-icon">
                        <Bike size={18} />
                      </span>
                    </div>

                    <div className="eta-driver-mae">
                      <span>ML model MAE</span>
                      <strong>{formatSeconds(driver.mlMae)}</strong>
                    </div>

                    <div className="eta-driver-baseline">
                      <span>Formula baseline MAE</span>
                      <strong>{formatSeconds(driver.baselineMae)}</strong>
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
                        : `${Math.abs(driver.improvement).toFixed(2)}% ${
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

            <p className="eta-driver-note">
              Driver comparisons are based only on the evaluated simulated
              deliveries shown here. Different delivery counts and routes can
              affect these averages.
            </p>
          </article>

          <article className="panel eta-error-breakdown">
            <div className="panel-heading">
              <div>
                <h3>Delivery-level error breakdown</h3>
                <p>Find the most and least accurate predictions in this evaluation.</p>
              </div>
              <span className="count-pill">{comparisons.length} records</span>
            </div>

            {comparisons.length === 0 ? (
              <p className="empty-state">
                Complete deliveries to see the prediction error breakdown.
              </p>
            ) : (
              <>
                <div className="eta-accuracy-highlights">
                  <div className="eta-highlight-card eta-best-card">
                    <span className="eta-highlight-label">MOST ACCURATE</span>
                    <strong>
                      Delivery #{mostAccurateDelivery.deliveryId}
                    </strong>
                    <span>{mostAccurateDelivery.driverName}</span>
                    <b>
                      {formatSeconds(mostAccurateDelivery.mlAbsoluteErrorSeconds)}
                      {" "}error
                    </b>
                  </div>

                  <div className="eta-highlight-card eta-worst-card">
                    <span className="eta-highlight-label">LEAST ACCURATE</span>
                    <strong>
                      Delivery #{leastAccurateDelivery.deliveryId}
                    </strong>
                    <span>{leastAccurateDelivery.driverName}</span>
                    <b>
                      {formatSeconds(leastAccurateDelivery.mlAbsoluteErrorSeconds)}
                      {" "}error
                    </b>
                  </div>
                </div>

                <div className="eta-error-distribution">
                  <div className="eta-distribution-heading">
                    <strong>ML prediction error distribution</strong>
                    <span>Number of deliveries in each range</span>
                  </div>

                  {errorBuckets.map((bucket) => (
                    <div className="eta-distribution-row" key={bucket.label}>
                      <span>{bucket.label}</span>
                      <div className="eta-distribution-track">
                        <div
                          className="eta-distribution-fill"
                          style={{
                            width: `${(bucket.count / comparisons.length) * 100}%`,
                          }}
                        />
                      </div>
                      <strong>{bucket.count}</strong>
                    </div>
                  ))}
                </div>

                <div className="eta-error-ranking">
                  <div className="eta-distribution-heading">
                    <strong>ML vs baseline error by delivery</strong>
                    <span>Lower bars indicate smaller absolute error</span>
                  </div>

                  {errorRankedRows.map((row) => (
                    <div className="eta-error-ranking-row" key={row.deliveryId}>
                      <div className="eta-error-ranking-title">
                        <strong>#{row.deliveryId} · {row.driverName}</strong>
                        <span>ML {formatSeconds(row.mlAbsoluteErrorSeconds)}</span>
                      </div>

                      <div className="eta-ranking-bars">
                        <div className="eta-ranking-track">
                          <div
                            className="eta-ranking-fill eta-ranking-ml"
                            style={{
                              width: `${((Number(row.mlAbsoluteErrorSeconds) || 0) / maxDeliveryError) * 100}%`,
                            }}
                          />
                        </div>
                        <div className="eta-ranking-track">
                          <div
                            className="eta-ranking-fill eta-ranking-baseline"
                            style={{
                              width: `${((Number(row.baselineAbsoluteErrorSeconds) || 0) / maxDeliveryError) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                      <div className="eta-ranking-legend">
                        <span>ML: {formatSeconds(row.mlAbsoluteErrorSeconds)}</span>
                        <span>Baseline: {formatSeconds(row.baselineAbsoluteErrorSeconds)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </article>

          <article className="panel eta-comparison-panel">
            <div className="panel-heading">
              <div>
                <h3>Delivery-level comparisons</h3>
                <p>Individual predictions versus simulated durations.</p>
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
              <div className="table-wrap eta-table-wrap">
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
                        <td>{formatSeconds(row.predictedEtaSeconds)}</td>
                        <td>{formatSeconds(row.baselineEtaSeconds)}</td>
                        <td>{formatSeconds(row.simulatedEtaSeconds)}</td>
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
                            <small>
                              {errorLabel(row.mlSignedErrorSeconds)}
                            </small>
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
    if (!storedToken || isTokenExpired(storedToken)) {
      return null;
    }
    try {
      return JSON.parse(sessionStorage.getItem("dispatchflow_user") || "null");
    } catch {
      return null;
    }
  });

  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [authPromptMessage, setAuthPromptMessage] = useState("");

  function handleAuthenticated(newToken, userData) {
    sessionStorage.setItem("dispatchflow_token", newToken);
    sessionStorage.setItem("dispatchflow_user", JSON.stringify(userData));
    setToken(newToken);
    setUser(userData);
    setShowAuthScreen(false);
    setAuthPromptMessage("");
    setError("");
  }

  function handleLogout() {
    sessionStorage.removeItem("dispatchflow_token");
    sessionStorage.removeItem("dispatchflow_user");
    setToken("");
    setUser(null);
    setSelectedDelivery(null);
    setError("");
  }

  function handleSessionExpired(message = "Your session has expired. Please sign in again.") {
    sessionStorage.removeItem("dispatchflow_token");
    sessionStorage.removeItem("dispatchflow_user");
    setToken("");
    setUser(null);
    setAuthPromptMessage(message);
    setShowAuthScreen(true);
  }
  const [activePage, setActivePage] = useState("overview");
  const [deliveries, setDeliveries] = useState([]);
  const [totalDeliveryCount, setTotalDeliveryCount] = useState(0);
const [drivers, setDrivers] = useState([]);
  const [trackingPositions, setTrackingPositions] = useState({});
  const [analytics, setAnalytics] = useState(emptyAnalytics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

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

  async function loadDashboard() {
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
        "Cannot connect to the backend. Please check the server connection and try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function openDeliveryDetails(id) {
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

  useEffect(() => {
    loadDashboard();
  }, [token]);

  useEffect(() => {
  const socketOptions = {
    reconnection: true,
  };
  if (token) {
    socketOptions.auth = { token };
  }

  const socket = io(API, socketOptions);

  socket.on("connect", () => {
    console.log("DispatchFlow live connection established");
  });

  socket.on("connect_error", (error) => {
    console.error("Socket connection error:", error.message);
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
}, [token]);


  const exportFilteredDeliveries = () => {
    if (filteredDeliveries.length === 0) return;

    const headers = ["Job ID", "Pickup", "Drop-off", "Priority", "Status", "Created At"];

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
  };

  const filteredDeliveries = deliveries.filter((delivery) => {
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

  const filteredDeliveryCount = filteredDeliveries.length;
  const totalPages = Math.ceil(filteredDeliveryCount / pageLimit);

  const paginatedDeliveries = filteredDeliveries.slice(
    (currentPage - 1) * pageLimit,
    currentPage * pageLimit
  );

  const totalDeliveries = totalDeliveryCount;

  const isAuthorizedDispatcher =
    Boolean(token) &&
    (user?.role === "admin" || user?.role === "operator");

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
            <Truck size={22} />
          </div>
          <div>
            <h1>DispatchFlow</h1>
            <span>DELIVERY OPERATIONS</span>
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <button type="button" className={`nav-item ${activePage === "overview" ? "selected" : ""}`} onClick={() => setActivePage("overview")}>
          <Activity size={18} /> Overview
        </button>
        <button type="button" className={`nav-item ${activePage === "deliveries" ? "selected" : ""}`} onClick={() => setActivePage("deliveries")}>
          <Package size={18} /> Deliveries
        </button>
        <button type="button" className={`nav-item ${activePage === "drivers" ? "selected" : ""}`} onClick={() => setActivePage("drivers")}>
          <Bike size={18} /> Drivers
        </button>
        <button type="button" className={`nav-item ${activePage === "eta" ? "selected" : ""}`} onClick={() => setActivePage("eta")}>
          <Gauge size={18} /> ETA Analytics
        </button>

        <div className="sidebar-bottom">
          {token && user ? (
            <div className="account-panel">
              <div className="account-label">SIGNED IN AS</div>
              <strong>{user?.name || user?.email || "DispatchFlow user"}</strong>
              {user?.role && (
                <span className="account-role-badge">{user.role}</span>
              )}
              <button type="button" onClick={handleLogout}>
                Sign out
              </button>
            </div>
          ) : (
            <div className="account-panel">
              <div className="account-label">PUBLIC ACCESS</div>
              <strong>Read-only explorer</strong>
              <button
                type="button"
                className="account-signin-button"
                onClick={() => setShowAuthScreen(true)}
              >
                <LogIn size={13} />
                Operator / Admin sign in
              </button>
            </div>
          )}
          <div className="system-indicator">
            <span /> System monitor
          </div>
          <p>Dispatch engine v1.0</p>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div>
            <div className="eyebrow">OPERATIONS / {activePage.toUpperCase()}</div>
            <h2>
              {activePage === "overview"
                ? "Dispatch overview"
                : activePage === "deliveries"
                  ? "Deliveries"
                  : activePage === "drivers"
                  ? "Driver fleet"
                  : "ETA analytics"}
            </h2>
            <p className="subheading">
              {activePage === "overview"
                ? "Monitor delivery jobs and driver availability in real time."
                : activePage === "deliveries"
                  ? "Review delivery jobs and inspect individual delivery details."
                  : activePage === "drivers"
                  ? "Monitor driver availability and completed deliveries."
                  : "Evaluate ETA predictions and compare model performance."}
            </p>
          </div>

          <div className="topbar-actions">
            {!token && (
              <button
                type="button"
                className="signin-button"
                onClick={() => setShowAuthScreen(true)}
              >
                <LogIn size={16} />
                <span>Sign in</span>
              </button>
            )}

            <button
              type="button"
              className="theme-toggle"
              onClick={() => setTheme((current) => current === "dark" ? "light" : "dark")}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
            </button>

            <button
              className="refresh-button"
              onClick={loadDashboard}
              disabled={refreshing}
            >
              <RefreshCw
                size={16}
                className={refreshing ? "refresh-spinning" : ""}
              />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </header>

        {error && <div className="error-banner">{error}</div>}

        {activePage === "overview" && (
          <>
        <section className="status-strip">
          <div className="live-dot" />
          <span>DISPATCH SERVICE</span>
          <strong>{error ? "Connection issue" : "Monitoring active"}</strong>
          <span className="updated-label">
            {lastUpdated
              ? `Updated ${lastUpdated.toLocaleTimeString()}`
              : "Connecting…"}
          </span>
        </section>

        <section className="stats-grid">
          <article className="stat-card">
            <div className="stat-top">
              <span>Total deliveries</span>
              <Package size={18} />
            </div>
            <strong>{totalDeliveries}</strong>
            <small>Jobs currently retained in queue</small>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>Completed</span>
              <CheckCircle2 size={18} />
            </div>
            <strong>{analytics.completed}</strong>
            <small>Completed queue jobs</small>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>In progress</span>
              <Truck size={18} />
            </div>
            <strong>{analytics.active}</strong>
            <small>Jobs being handled by workers</small>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>Waiting</span>
              <Clock3 size={18} />
            </div>
            <strong>{analytics.waiting + analytics.delayed}</strong>
            <small>Jobs awaiting processing</small>
          </article>
        </section>

        <section className="stats-grid analytics-grid">
          <article className="stat-card">
            <div className="stat-top">
              <span>Success rate</span>
              <Gauge size={18} />
            </div>
            <strong>{analytics.successRate}%</strong>
            <small>Of retained finished jobs</small>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>Average processing</span>
              <Timer size={18} />
            </div>
            <strong>
              {formatDuration(analytics.averageProcessingTimeMs)}
            </strong>
            <small>Average worker execution time</small>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>Failed jobs</span>
              <AlertTriangle size={18} />
            </div>
            <strong>{analytics.failed}</strong>
            <small>Jobs currently marked failed</small>
          </article>

          <article className="stat-card">
            <div className="stat-top">
              <span>Delayed jobs</span>
              <Clock3 size={18} />
            </div>
            <strong>{analytics.delayed}</strong>
            <small>Scheduled for later processing</small>
          </article>
        </section>

          </>
        )}

        {activePage === "overview" && (
          <>
            {isAuthorizedDispatcher ? (
              <CreateDelivery
                onCreated={loadDashboard}
                token={token}
                onUnauthorized={handleSessionExpired}
              />
            ) : (
              <section className="panel create-delivery-panel public-readonly-panel">
                <div className="public-readonly-content">
                  <div className="public-readonly-text">
                    <div className="public-readonly-badge">
                      <Lock size={14} />
                      <span>{token ? "RESTRICTED ACCESS" : "PUBLIC READ-ONLY MODE"}</span>
                    </div>
                    <h3>Dispatch new delivery</h3>
                    <p>
                      {token
                        ? "Your account role does not have permission to dispatch new deliveries."
                        : "Explore live queue metrics, active routes, drivers, and ML ETA analytics. Sign in as an Admin or Operator to create deliveries."}
                    </p>
                  </div>
                  {!token && (
                    <button
                      type="button"
                      className="refresh-button"
                      onClick={() => setShowAuthScreen(true)}
                    >
                      <LogIn size={16} />
                      Sign in to dispatch
                    </button>
                  )}
                </div>
              </section>
            )}
            <DispatchMap
              deliveries={deliveries}
              drivers={drivers}
              trackingPositions={trackingPositions}
            />
          </>
        )}

        {activePage === "overview" && (
        <section className="content-grid">
          <article className="panel deliveries-panel">
            <div className="panel-heading">
              <div>
                <h3>Recent deliveries</h3>
                <p>Choose a job to view its details</p>
              </div>
              <span className="count-pill">{deliveries.length} jobs</span>
            </div>

            {loading ? (
              <p className="empty-state">Loading deliveries…</p>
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
                    </tr>
                  </thead>
                  <tbody>
                    {deliveries
                      .slice()
                      .reverse()
                      .slice(0, 10)
                      .map((delivery) => (
                        <tr
                          key={delivery.id}
                          className={`delivery-table-row ${
                            selectedDelivery?.id === delivery.id
                              ? "is-selected"
                              : ""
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
                          aria-label={`View details for delivery ${delivery.id}`}
                        >
                          <td className="job-id">#{delivery.id}</td>
                          <td>
                            <div className="route-cell">
                              <strong>{delivery.pickup}</strong>
                              <span>↓ {delivery.dropoff}</span>
                            </div>
                          </td>
                          <td>
                            <span className={`priority ${delivery.priority}`}>
                              {delivery.priority}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`status-badge ${delivery.status}`}
                            >
                              {formatStatus(delivery.status)}
                            </span>
                          </td>
                          <td className="time-cell">
                            {formatTime(delivery.createdAt || delivery.created_at)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>

          <DeliveryDetails
            delivery={selectedDelivery}
            loading={detailLoading}
            error={detailError}
            onClose={() => {
              setSelectedDelivery(null);
              setDetailError("");
            }}
          />

          <article className="panel drivers-panel">
            <div className="panel-heading">
              <div>
                <h3>Driver fleet</h3>
                <p>Current driver availability</p>
              </div>
              <span className="count-pill">{drivers.length} drivers</span>
            </div>

            {drivers.map((driver) => (
              <div className="driver-row" key={driver.id}>
                <div className="driver-avatar">
                  <Bike size={19} />
                </div>
                <div className="driver-info">
                  <strong>{driver.name}</strong>
                  <span>{driver.location}</span>
                </div>
                <div className="driver-right">
                  <span className={`driver-status ${driver.status}`}>
                    {driver.status}
                  </span>
                  <small>{driver.deliveriesCompleted} completed</small>
                </div>
              </div>
            ))}

            {!loading && drivers.length === 0 && (
              <p className="empty-state">
                No drivers returned by the API.
              </p>
            )}
          </article>
        </section>
        )}

        {activePage === "deliveries" && (
          <section className="content-grid">
            <article className="panel deliveries-panel">
              <div className="panel-heading">
                <div>
                  <h3>All deliveries</h3>
                  <p>Select a job to view its details</p>
                </div>
                <span className="count-pill">{filteredDeliveryCount} jobs</span>
              </div>

              <div className="delivery-toolbar">
                <input
                  type="search"
                  className="delivery-search-input"
                  placeholder="Search by job ID, pickup or drop-off..."
                  aria-label="Search deliveries"
                  value={deliverySearch}
                  onChange={(event) => {
                    setDeliverySearch(event.target.value);
                    setCurrentPage(1);
                  }}
                />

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
                /><input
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


                <button
                  type="button"
                  className="clear-filters-button"
                  disabled={
                    !deliverySearch &&
                    !deliveryStatusFilter &&
                    !deliveryPriorityFilter &&
                    !deliveryStartDate &&
                    !deliveryEndDate
                  }
                  onClick={() => {
                    setDeliverySearch("");
                    setDeliveryStatusFilter("");
                    setDeliveryPriorityFilter("");
                    setDeliveryStartDate("");
                    setDeliveryEndDate("");
                    setCurrentPage(1);
                  }}
                >
                  Clear filters
                </button>

                <button
                  type="button"
                  className="export-csv-button"
                  onClick={exportFilteredDeliveries}
                  disabled={loading || filteredDeliveryCount === 0}
                  title="Export all deliveries matching the current filters"
                >
                  Export CSV ({filteredDeliveryCount})
                </button>

              </div>

              {loading ? (
                <p className="empty-state">Loading deliveries…</p>
              ) : paginatedDeliveries.length === 0 ? (
                <p className="empty-state">No deliveries match your search or filters.</p>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>JOB</th><th>ROUTE</th><th>PRIORITY</th><th>STATUS</th><th>CREATED</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedDeliveries.map((delivery) => (
                        <tr
                          key={delivery.id}
                          className={`delivery-table-row ${selectedDelivery?.id === delivery.id ? "is-selected" : ""}`}
                          onClick={() => openDeliveryDetails(delivery.id)}
                          tabIndex={0}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              openDeliveryDetails(delivery.id);
                            }
                          }}
                          aria-label={`View details for delivery ${delivery.id}`}
                        >
                          <td className="job-id">#{delivery.id}</td>
                          <td><div className="route-cell"><strong>{delivery.pickup}</strong><span>↓ {delivery.dropoff}</span></div></td>
                          <td><span className={`priority ${delivery.priority}`}>{delivery.priority}</span></td>
                          <td><span className={`status-badge ${delivery.status}`}>{formatStatus(delivery.status)}</span></td>
                          <td className="time-cell">{formatTime(delivery.createdAt || delivery.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="delivery-pagination">
                <span className="delivery-results-count">
                  {filteredDeliveryCount === 0
                    ? "No results"
                    : `Showing ${(currentPage - 1) * pageLimit + 1}–${Math.min(currentPage * pageLimit, filteredDeliveryCount)} of ${filteredDeliveryCount}`}
                </span>

                <div className="delivery-pagination-actions">
                  <button
                    type="button"
                    className="pagination-button"
                    disabled={currentPage <= 1 || loading}
                    onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                  >
                    Previous
                  </button>

                  <span className="delivery-page-number">
                    Page {currentPage} of {Math.max(totalPages, 1)}
                  </span>

                  <button
                    type="button"
                    className="pagination-button"
                    disabled={totalPages === 0 || currentPage >= totalPages || loading}
                    onClick={() => setCurrentPage((page) => page + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </article>
            <DeliveryDetails
              delivery={selectedDelivery}
              loading={detailLoading}
              error={detailError}
              onClose={() => {
                setSelectedDelivery(null);
                setDetailError("");
              }}
            />
          </section>
        )}

        {activePage === "drivers" && (
          <section className="content-grid drivers-page-grid">
            <article className="panel drivers-panel drivers-fleet-panel">
              <div className="panel-heading">
                <div><h3>Driver fleet</h3><p>Current driver availability</p></div>
                <span className="count-pill">{drivers.length} drivers</span>
              </div>
              {drivers.map((driver) => (
                <div className="driver-row" key={driver.id}>
                  <div className="driver-avatar"><Bike size={19} /></div>
                  <div className="driver-info"><strong>{driver.name}</strong><span>{driver.location}</span></div>
                  <div className="driver-right">
                    <span className={`driver-status ${driver.status}`}>{driver.status}</span>
                    <small>{driver.deliveriesCompleted} completed</small>
                  </div>
                </div>
              ))}
              {!loading && drivers.length === 0 && <p className="empty-state">No drivers returned by the API.</p>}
            </article>
          </section>
        )}

        {activePage === "eta" && (
          <EtaAnalytics
            token={token}
            onUnauthorized={handleSessionExpired}
          />
        )}

        <footer>
          DispatchFlow · Queue-based delivery dispatch simulator
          <span>Built with React, Express & BullMQ</span>
        </footer>
      </section>
    </main>
  );
}

export default App;
