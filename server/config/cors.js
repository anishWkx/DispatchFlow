const DEFAULT_ALLOWED_ORIGINS = [
  "https://dispatch-flow-six.vercel.app",
  "https://dispatch-flow-git-main-anish-and-team.vercel.app",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
];

function normalizeOrigin(origin) {
  return String(origin || "").trim().replace(/\/+$/, "");
}

function getAllowedOrigins() {
  const configured = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(",")
    : [];

  const origins = new Set(DEFAULT_ALLOWED_ORIGINS.map(normalizeOrigin));

  for (const rawOrigin of configured) {
    const normalized = normalizeOrigin(rawOrigin);
    // Reject wildcard entries so credentials are never paired with "*".
    if (normalized && normalized !== "*") {
      origins.add(normalized);
    }
  }

  return Array.from(origins);
}

function isOriginAllowed(origin) {
  // Allow same-origin and non-browser requests that omit the Origin header.
  if (!origin) {
    return true;
  }

  const normalized = normalizeOrigin(origin);
  return getAllowedOrigins().includes(normalized);
}

function corsOriginCallback(origin, callback) {
  return callback(null, isOriginAllowed(origin));
}

function allowSocketRequest(req, callback) {
  if (isOriginAllowed(req.headers?.origin)) {
    return callback(null, true);
  }

  return callback("Origin not allowed by CORS", false);
}

const EXPRESS_CORS_OPTIONS = {
  origin: corsOriginCallback,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
};

const SOCKET_CORS_OPTIONS = {
  origin: corsOriginCallback,
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
};

module.exports = {
  DEFAULT_ALLOWED_ORIGINS,
  EXPRESS_CORS_OPTIONS,
  SOCKET_CORS_OPTIONS,
  allowSocketRequest,
  getAllowedOrigins,
  isOriginAllowed,
  normalizeOrigin,
};
