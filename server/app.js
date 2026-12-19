
const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const deliveryRoutes = require("./routes/deliveryRoutes");
const driverRoutes = require("./routes/driverRoutes");

const {
  authenticateToken,
} = require("./middleware/authMiddleware");
const { EXPRESS_CORS_OPTIONS } = require("./config/cors");

const app = express();

app.use(cors(EXPRESS_CORS_OPTIONS));
app.use(express.json());

// Welcome route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to DispatchFlow API!",
    status: "running",
  });
});

// Public health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    service: "DispatchFlow Backend",
    status: "healthy",
  });
});

// Enforce JWT authentication on all write/mutation requests while
// keeping read-only GET endpoints publicly accessible.
function requireAuthForWrites(req, res, next) {
  if (
    req.method === "GET" ||
    req.method === "HEAD" ||
    req.method === "OPTIONS"
  ) {
    return next();
  }

  return authenticateToken(req, res, next);
}

// Public authentication routes
app.use("/api/auth", authRoutes);

// Public read endpoints + JWT-protected write endpoints
app.use("/api/deliveries", requireAuthForWrites, deliveryRoutes);
app.use("/api/drivers", requireAuthForWrites, driverRoutes);

module.exports = app;
