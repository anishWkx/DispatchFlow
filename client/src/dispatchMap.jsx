import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowRight,
  Maximize2,
  PanelRightOpen,
  Radio,
  X,
} from "lucide-react";
import "./DispatchMap.css";
import locationConfig from "../../shared/locations.json";

const locations = locationConfig.locations;

const ACTIVE_STATUSES = ["assigned", "picked_up", "in_transit"];

const ROUTE_COLORS = {
  assigned: "#f59e0b",
  picked_up: "#38bdf8",
  in_transit: "#10b981",
};

const TRUCK_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`;

const hubIcon = L.divIcon({
  className: "",
  html: `<div class="hub-map-marker"></div>`,
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

const pickupIcon = L.divIcon({
  className: "",
  html: `<div class="pickup-map-marker"><span>P</span></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

const dropoffIcon = L.divIcon({
  className: "",
  html: `<div class="dropoff-map-marker"><span>D</span></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

const makeDriverIcon = (variant = "available") =>
  L.divIcon({
    className: "",
    html: `<div class="driver-map-marker ${variant === "live" ? "is-live" : variant === "busy" ? "is-busy" : ""}">${TRUCK_SVG}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });

const driverAvailableIcon = makeDriverIcon("available");
const driverBusyIcon = makeDriverIcon("busy");
const driverLiveIcon = makeDriverIcon("live");

const routeCache = new Map();

async function fetchRoadRoute(pickup, dropoff, signal) {
  const [pickupLat, pickupLon] = pickup.coords;
  const [dropoffLat, dropoffLon] = dropoff.coords;

  const cacheKey = [pickupLat, pickupLon, dropoffLat, dropoffLon].join(",");

  if (routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey);
  }

  const url =
    `https://router.project-osrm.org/route/v1/driving/` +
    `${pickupLon},${pickupLat};${dropoffLon},${dropoffLat}` +
    `?overview=full&geometries=geojson&steps=false`;

  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error("Routing service is unavailable.");
  }

  const data = await response.json();

  if (data.code !== "Ok" || !data.routes?.length) {
    throw new Error("No driving route found.");
  }

  const roadRoute = data.routes[0];
  routeCache.set(cacheKey, roadRoute);

  return roadRoute;
}

function findLocation(value) {
  const normalized = String(value || "").trim().toLowerCase();

  if (!normalized) return null;

  return (
    locations.find((location) => location.name.toLowerCase() === normalized) ||
    locations.find(
      (location) =>
        normalized.includes(location.name.toLowerCase()) ||
        location.name.toLowerCase().includes(normalized)
    ) ||
    null
  );
}

function getRoutePositions(route) {
  return (
    route?.geometry?.coordinates?.map(([longitude, latitude]) => [
      latitude,
      longitude,
    ]) || []
  );
}

function getPositionAlongRoute(positions, progress) {
  if (!positions.length) return null;
  if (positions.length === 1) return positions[0];

  const segments = [];
  let totalLength = 0;

  for (let i = 0; i < positions.length - 1; i++) {
    const [lat1, lon1] = positions[i];
    const [lat2, lon2] = positions[i + 1];

    const meanLat = ((lat1 + lat2) / 2) * (Math.PI / 180);
    const latDistance = lat2 - lat1;
    const lonDistance = (lon2 - lon1) * Math.cos(meanLat);
    const length = Math.hypot(latDistance, lonDistance);

    segments.push(length);
    totalLength += length;
  }

  if (totalLength === 0) return positions[0];

  let remaining = Math.max(0, Math.min(1, progress)) * totalLength;

  for (let i = 0; i < segments.length; i++) {
    if (remaining <= segments[i] || i === segments.length - 1) {
      const ratio = segments[i] === 0 ? 0 : remaining / segments[i];

      const [lat1, lon1] = positions[i];
      const [lat2, lon2] = positions[i + 1];

      return [lat1 + (lat2 - lat1) * ratio, lon1 + (lon2 - lon1) * ratio];
    }

    remaining -= segments[i];
  }

  return positions[positions.length - 1];
}

function formatStatus(status) {
  const value = String(status || "unknown").toLowerCase();
  const labels = {
    pending: "Pending",
    waiting: "Waiting",
    assigned: "Assigned",
    picked_up: "Picked up",
    in_transit: "In transit",
    delivered: "Delivered",
    completed: "Completed",
    failed: "Failed",
    delayed: "Delayed",
  };
  return labels[value] || value.replaceAll("_", " ");
}

function getTrackingPosition(tracking) {
  if (
    !tracking ||
    !Number.isFinite(Number(tracking.latitude)) ||
    !Number.isFinite(Number(tracking.longitude))
  ) {
    return null;
  }

  return [Number(tracking.latitude), Number(tracking.longitude)];
}

function MapControls({ positions, focusKey, focusPositions }) {
  const map = useMap();
  const hasFittedInitial = useRef(false);

  useEffect(() => {
    if (!hasFittedInitial.current && positions.length > 1) {
      hasFittedInitial.current = true;
      map.fitBounds(positions, {
        padding: [48, 48],
        maxZoom: 12,
        animate: false,
      });
    }
  }, [map, positions]);

  useEffect(() => {
    if (focusKey && focusPositions.length > 1) {
      map.fitBounds(focusPositions, {
        padding: [52, 52],
        maxZoom: 13,
        animate: true,
      });
    }
  }, [map, focusKey, focusPositions]);

  function resetView() {
    if (positions.length > 1) {
      map.fitBounds(positions, {
        padding: [48, 48],
        maxZoom: 13,
      });
    } else {
      map.setView(locations[0].coords, 12);
    }
  }

  return (
    <div className="map-overlay-actions">
      <button
        className="map-reset-button"
        type="button"
        onClick={resetView}
        title="Fit all active routes in view"
      >
        <Maximize2 size={13} />
        Fit fleet
      </button>
    </div>
  );
}

export default function DispatchMap({
  deliveries = [],
  drivers = [],
  trackingPositions = {},
  theme = "dark",
  selectedDeliveryId,
  onSelectDelivery,
  onInspectDelivery,
}) {
  const [internalSelected, setInternalSelected] = useState("all");
  const selected =
    selectedDeliveryId !== undefined ? String(selectedDeliveryId || "all") : internalSelected;

  const [route, setRoute] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [animatedPositions, setAnimatedPositions] = useState({});
  const [fleetRoutes, setFleetRoutes] = useState({});

  function selectDelivery(id) {
    const next = String(id || "all");
    if (onSelectDelivery) {
      onSelectDelivery(next === "all" ? null : next);
    } else {
      setInternalSelected(next);
    }
  }

  const selectedDelivery = deliveries.find(
    (delivery) => String(delivery.id) === selected
  );

  const pickup = selectedDelivery ? findLocation(selectedDelivery.pickup) : null;
  const dropoff = selectedDelivery ? findLocation(selectedDelivery.dropoff) : null;

  const status = String(selectedDelivery?.status || "").toLowerCase();
  const selectedTracking = trackingPositions[String(selectedDelivery?.id)];
  const selectedGpsPosition = getTrackingPosition(selectedTracking);

  const statusSteps = [
    { key: "assigned", label: "Assigned" },
    { key: "picked_up", label: "Picked up" },
    { key: "in_transit", label: "In transit" },
    { key: "delivered", label: "Delivered" },
  ];

  const normalizedStepStatus = status === "completed" ? "delivered" : status;
  const currentStep = Math.max(
    0,
    statusSteps.findIndex((step) => step.key === normalizedStepStatus)
  );

  const progressPercentage =
    selectedTracking?.progressPercentage != null && status === "in_transit"
      ? Math.min(100, Math.max(0, Number(selectedTracking.progressPercentage)))
      : status === "delivered" || status === "completed"
        ? 100
        : status === "in_transit"
          ? 75
          : status === "picked_up"
            ? 45
            : 20;

  const assignedDriver = selectedDelivery?.driver_id
    ? drivers.find(
        (driver) => Number(driver.id) === Number(selectedDelivery.driver_id)
      )
    : null;

  const activeDeliveries = useMemo(
    () =>
      deliveries.filter((delivery) =>
        ACTIVE_STATUSES.includes(String(delivery.status || "").toLowerCase())
      ),
    [deliveries]
  );

  const availableDrivers = drivers.filter(
    (driver) => String(driver.status || "").toLowerCase() === "available"
  ).length;

  const additionalRouteDeliveries = useMemo(
    () =>
      activeDeliveries
        .filter((delivery) => String(delivery.id) !== selected)
        .filter(
          (delivery) =>
            findLocation(delivery.pickup) && findLocation(delivery.dropoff)
        )
        .slice(0, 4),
    [activeDeliveries, selected]
  );

  useEffect(() => {
    const controller = new AbortController();

    async function loadFleetRoutes() {
      setFleetRoutes({});
      const nextRoutes = {};

      for (const delivery of additionalRouteDeliveries) {
        if (controller.signal.aborted) return;

        const routePickup = findLocation(delivery.pickup);
        const routeDropoff = findLocation(delivery.dropoff);

        if (!routePickup || !routeDropoff) continue;

        try {
          const roadRoute = await fetchRoadRoute(
            routePickup,
            routeDropoff,
            controller.signal
          );

          if (controller.signal.aborted) return;

          nextRoutes[delivery.id] = roadRoute;
          setFleetRoutes({ ...nextRoutes });
        } catch (error) {
          if (error.name !== "AbortError") {
            console.warn(
              `Could not load route for job ${delivery.id}:`,
              error.message
            );
          }
        }
      }
    }

    loadFleetRoutes();

    return () => controller.abort();
  }, [additionalRouteDeliveries]);

  const routePositions = useMemo(() => getRoutePositions(route), [route]);

  useEffect(() => {
    if (!pickup || !dropoff) {
      setRoute(null);
      setRouteError("");
      setRouteLoading(false);
      return;
    }

    const controller = new AbortController();

    async function loadRoute() {
      setRoute(null);
      setRouteError("");
      setRouteLoading(true);

      try {
        const roadRoute = await fetchRoadRoute(
          pickup,
          dropoff,
          controller.signal
        );

        setRoute(roadRoute);
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Route loading error:", error);
          setRouteError(error.message || "Could not load road route.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setRouteLoading(false);
        }
      }
    }

    loadRoute();

    return () => controller.abort();
  }, [pickup, dropoff]);

  const animationRoutes = useMemo(() => {
    const result = {};

    for (const delivery of activeDeliveries) {
      const deliveryStatus = String(delivery.status || "").toLowerCase();

      if (deliveryStatus !== "in_transit") continue;

      const deliveryRoute =
        String(delivery.id) === selected ? route : fleetRoutes[delivery.id];

      const positions = getRoutePositions(deliveryRoute);

      if (positions.length > 1) {
        result[String(delivery.id)] = positions;
      }
    }

    return result;
  }, [activeDeliveries, selected, route, fleetRoutes]);

  useEffect(() => {
    const deliveryIds = Object.keys(animationRoutes);

    if (deliveryIds.length === 0) {
      setAnimatedPositions({});
      return;
    }

    const duration = 15000;
    const startTime = Date.now();

    setAnimatedPositions((previous) => {
      const next = { ...previous };
      deliveryIds.forEach((id) => {
        next[id] = animationRoutes[id][0];
      });
      return next;
    });

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);

      const nextPositions = {};
      deliveryIds.forEach((id) => {
        nextPositions[id] = getPositionAlongRoute(animationRoutes[id], progress);
      });

      setAnimatedPositions((previous) => ({
        ...previous,
        ...nextPositions,
      }));

      if (progress >= 1) {
        clearInterval(interval);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [animationRoutes]);

  const isTracking = status === "in_transit" || status === "delivered";

  const truckPosition =
    selectedGpsPosition ||
    (status === "delivered" && routePositions.length > 1
      ? routePositions[routePositions.length - 1]
      : animatedPositions[String(selectedDelivery?.id)] || null);

  const distanceKm = route ? (route.distance / 1000).toFixed(2) : null;
  const durationMinutes = route ? Math.round(route.duration / 60) : null;

  const allMapPositions = useMemo(() => {
    const positions = locations.map((loc) => loc.coords);

    positions.push(...routePositions);

    for (const roadRoute of Object.values(fleetRoutes)) {
      positions.push(...getRoutePositions(roadRoute));
    }

    return positions;
  }, [routePositions, fleetRoutes]);

  const focusPositions = useMemo(() => {
    if (routePositions.length > 1) return routePositions;
    const pts = [];
    if (pickup) pts.push(pickup.coords);
    if (dropoff) pts.push(dropoff.coords);
    return pts;
  }, [routePositions, pickup, dropoff]);

  const tileUrl = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

  const tileAttribution =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

  return (
    <section
      className={`map-panel ${theme === "light" ? "is-light" : "is-dark"}`}
    >
      <div className="map-panel-header">
        <div className="map-panel-title">
          <span className="map-eyebrow">
            <span className="map-eyebrow-dot" />
            Live Fleet Telemetry
          </span>
          <h3>Fleet command map</h3>
          <p>OSRM road geometry with real-time Socket.IO GPS coordinates.</p>
        </div>

        <div className="map-header-controls">
          <div className="map-hud-pills">
            <span className="map-hud-pill is-live">
              Active <strong>{activeDeliveries.length}</strong>
            </span>
            <span className="map-hud-pill">
              Ready <strong>{availableDrivers}</strong>
            </span>
          </div>

          <select
            className="map-select"
            value={selected}
            onChange={(event) => selectDelivery(event.target.value)}
            aria-label="Select delivery on map"
          >
            <option value="all">All active routes</option>
            {deliveries.map((delivery) => (
              <option key={delivery.id} value={String(delivery.id)}>
                Job #{delivery.id} · {formatStatus(delivery.status)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="dispatch-map">
        <MapContainer
          center={locations[0].coords}
          zoom={11}
          scrollWheelZoom
          className="leaflet-map"
        >
          <TileLayer
            attribution={tileAttribution}
            url={tileUrl}
            maxZoom={19}
          />

          <MapControls
            positions={allMapPositions}
            focusKey={selected !== "all" ? `${selected}-${focusPositions.length}` : ""}
            focusPositions={focusPositions}
          />

          {/* Neutral hub dots so idle locations don't collide with active route pins */}
          {locations.map((location) => (
            <Marker
              key={location.name}
              position={location.coords}
              icon={hubIcon}
            >
              <Popup>
                <strong>{location.name}</strong>
                <br />
                Dispatch hub
              </Popup>
            </Marker>
          ))}

          {/* Stored driver positions */}
          {drivers.map((driver) => {
            const driverLocation = findLocation(driver.location);
            if (!driverLocation) return null;

            if (
              isTracking &&
              assignedDriver &&
              Number(driver.id) === Number(assignedDriver.id)
            ) {
              return null;
            }

            const driverStatus = String(driver.status || "").toLowerCase();

            return (
              <Marker
                key={driver.id}
                position={driverLocation.coords}
                icon={
                  driverStatus === "busy"
                    ? driverBusyIcon
                    : driverAvailableIcon
                }
              >
                <Popup>
                  <strong>{driver.name}</strong>
                  <br />
                  Hub: {driver.location}
                  <br />
                  Status: {formatStatus(driver.status)}
                </Popup>
              </Marker>
            );
          })}

          {/* Other active delivery routes and vehicles */}
          {additionalRouteDeliveries.map((delivery) => {
            const roadRoute = fleetRoutes[delivery.id];
            const positions = getRoutePositions(roadRoute);
            const deliveryStatus = String(delivery.status || "").toLowerCase();
            const routeColor = ROUTE_COLORS[deliveryStatus] || "#818cf8";
            const routePickup = findLocation(delivery.pickup);
            const routeDropoff = findLocation(delivery.dropoff);

            const liveTracking = trackingPositions[String(delivery.id)];
            const liveTruckPosition = getTrackingPosition(liveTracking);
            const otherTruckPosition =
              liveTruckPosition || animatedPositions[String(delivery.id)];

            const otherDriver = drivers.find(
              (driver) => Number(driver.id) === Number(delivery.driver_id)
            );

            return (
              <Fragment key={delivery.id}>
                {positions.length > 1 && (
                  <Polyline
                    positions={positions}
                    pathOptions={{
                      color: routeColor,
                      weight: 3.5,
                      opacity: 0.72,
                      dashArray: "7 6",
                    }}
                    eventHandlers={{
                      click: () => selectDelivery(delivery.id),
                    }}
                  />
                )}

                {selected === "all" && routePickup && (
                  <Marker
                    position={routePickup.coords}
                    icon={pickupIcon}
                    eventHandlers={{
                      click: () => selectDelivery(delivery.id),
                    }}
                  >
                    <Popup>
                      <strong>Job #{delivery.id} pickup</strong>
                      <br />
                      {delivery.pickup}
                    </Popup>
                  </Marker>
                )}

                {selected === "all" && routeDropoff && (
                  <Marker
                    position={routeDropoff.coords}
                    icon={dropoffIcon}
                    eventHandlers={{
                      click: () => selectDelivery(delivery.id),
                    }}
                  >
                    <Popup>
                      <strong>Job #{delivery.id} drop-off</strong>
                      <br />
                      {delivery.dropoff}
                    </Popup>
                  </Marker>
                )}

                {deliveryStatus === "in_transit" && otherTruckPosition && (
                  <Marker
                    position={otherTruckPosition}
                    icon={driverLiveIcon}
                    eventHandlers={{
                      click: () => selectDelivery(delivery.id),
                    }}
                  >
                    <Popup>
                      <strong>{otherDriver?.name || "Delivery vehicle"}</strong>
                      <br />
                      Job #{delivery.id} · In transit
                      <br />
                      {liveTruckPosition
                        ? "Live GPS simulation"
                        : "Fallback road animation"}
                    </Popup>
                  </Marker>
                )}
              </Fragment>
            );
          })}

          {/* Highlighted selected delivery route */}
          {routePositions.length > 1 && (
            <>
              <Polyline
                positions={routePositions}
                pathOptions={{
                  color: "#818cf8",
                  weight: 10,
                  opacity: 0.22,
                }}
              />
              <Polyline
                positions={routePositions}
                pathOptions={{
                  color: "#818cf8",
                  weight: 4.5,
                  opacity: 1,
                }}
              />
            </>
          )}

          {pickup && (
            <Marker position={pickup.coords} icon={pickupIcon}>
              <Popup>
                <strong>Pickup · Job #{selectedDelivery.id}</strong>
                <br />
                {selectedDelivery.pickup}
              </Popup>
            </Marker>
          )}

          {dropoff && (
            <Marker position={dropoff.coords} icon={dropoffIcon}>
              <Popup>
                <strong>Drop-off · Job #{selectedDelivery.id}</strong>
                <br />
                {selectedDelivery.dropoff}
              </Popup>
            </Marker>
          )}

          {truckPosition && (
            <Marker position={truckPosition} icon={driverLiveIcon}>
              <Popup>
                <strong>{assignedDriver?.name || "Delivery vehicle"}</strong>
                <br />
                Job #{selectedDelivery?.id} · {formatStatus(status)}
                <br />
                {selectedGpsPosition
                  ? "Backend GPS simulation · OSRM route"
                  : "Fallback simulated movement"}
              </Popup>
            </Marker>
          )}
        </MapContainer>

        <div className="map-status-overlay">
          <Radio size={13} />
          {selectedDelivery ? (
            routeLoading ? (
              <span>Calculating OSRM road route…</span>
            ) : routeError ? (
              <span className="map-overlay-error">{routeError}</span>
            ) : selectedGpsPosition ? (
              <span>
                GPS locked · <strong>#{selectedDelivery.id}</strong>
              </span>
            ) : (
              <span>
                Viewing <strong>#{selectedDelivery.id}</strong>
                {distanceKm ? ` · ${distanceKm} km` : ""}
              </span>
            )
          ) : (
            <span>Click any route or job row to focus telemetry</span>
          )}
        </div>
      </div>

      {/* Compact Telemetry Dock for Selected Delivery */}
      {selectedDelivery && (
        <div className="selected-delivery-dock">
          <div className="dock-top-row">
            <div className="dock-route">
              <span className="dock-job-id">#{selectedDelivery.id}</span>
              <span className="dock-route-text">
                {selectedDelivery.pickup}
                <ArrowRight size={13} />
                {selectedDelivery.dropoff}
              </span>
              <span className={`status-badge ${status}`}>
                {formatStatus(status)}
              </span>
              <span className={`priority ${selectedDelivery.priority}`}>
                {selectedDelivery.priority || "normal"}
              </span>
            </div>

            <div className="dock-actions">
              {onInspectDelivery && (
                <button
                  type="button"
                  className="dock-inspect-button"
                  onClick={() => onInspectDelivery(selectedDelivery.id)}
                >
                  <PanelRightOpen size={13} />
                  Timeline & ML
                </button>
              )}
              <button
                type="button"
                className="dock-clear-button"
                onClick={() => selectDelivery("all")}
                aria-label="Clear map selection"
                title="Show all routes"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="dock-metrics-grid">
            <div className="dock-metric">
              <span>Road distance</span>
              <strong>
                {routeLoading ? "…" : distanceKm ? `${distanceKm} km` : "—"}
              </strong>
            </div>
            <div className="dock-metric">
              <span>Est. drive time</span>
              <strong>
                {routeLoading
                  ? "…"
                  : durationMinutes !== null
                    ? `${durationMinutes} min`
                    : "—"}
              </strong>
            </div>
            <div className="dock-metric">
              <span>Sim. speed</span>
              <strong>
                {selectedTracking
                  ? `${Number(selectedTracking.speedKmph || 0).toFixed(1)} km/h`
                  : "—"}
              </strong>
            </div>
            <div className="dock-metric">
              <span>Remaining</span>
              <strong>
                {selectedTracking?.remainingDistanceKm != null
                  ? `${Number(selectedTracking.remainingDistanceKm).toFixed(2)} km`
                  : `${progressPercentage}% done`}
              </strong>
            </div>
          </div>

          <div className="dock-progress">
            <div className="tracking-progress-track">
              <div
                className="tracking-progress-fill"
                style={{ width: `${progressPercentage}%` }}
              />
            </div>

            <div className="dock-steps">
              <div className="dock-steps-list">
                {statusSteps.map((step, index) => {
                  const completed = index <= currentStep;
                  const active = index === currentStep;
                  return (
                    <span
                      key={step.key}
                      className={`tracking-step-inline ${
                        completed ? "completed" : ""
                      } ${active ? "active" : ""}`}
                    >
                      <i />
                      {step.label}
                    </span>
                  );
                })}
              </div>

              <span className="dock-driver-chip">
                <span className="dock-driver-chip-dot" />
                {assignedDriver ? (
                  <>
                    Driver <strong>{assignedDriver.name}</strong>
                  </>
                ) : (
                  "Awaiting driver"
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="map-footer">
        <div className="map-legend">
          <span>
            <i className="legend-pickup" /> Pickup
          </span>
          <span>
            <i className="legend-dropoff" /> Drop-off
          </span>
          <span>
            <i className="legend-driver" /> Live GPS vehicle
          </span>
          <span>
            <i className="legend-hub" /> Dispatch hub
          </span>
        </div>

        <span className="fleet-map-note">
          Estimates use OSRM road data · Not live traffic
        </span>
      </div>
    </section>
  );
}
