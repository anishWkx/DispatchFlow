
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

let io;

function initializeSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
    origin: [
  "https://dispatch-flow-six.vercel.app",
  "https://dispatch-flow-git-main-anish-and-team.vercel.app",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
],
      methods: ["GET", "POST"],
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    // Allow unauthenticated visitors as read-only dashboard observers.
    if (!token) {
      socket.user = null;
      socket.isAuthenticated = false;
      return next();
    }

    if (!process.env.JWT_SECRET) {
      return next(new Error("Authentication service is not configured"));
    }

    jwt.verify(
      token,
      process.env.JWT_SECRET,
      { issuer: "dispatchflow-api" },
      (error, decoded) => {
        if (error) {
          return next(new Error("Invalid or expired authentication token"));
        }

        socket.user = {
          userId: decoded.userId,
          email: decoded.email,
          role: decoded.role,
        };
        socket.isAuthenticated = true;

        next();
      }
    );
  });

  io.on("connection", (socket) => {
    const clientLabel = socket.isAuthenticated
      ? `user ${socket.user.userId}`
      : `public observer ${socket.id}`;

    console.log(`Socket connected: ${clientLabel}`);

    // Prevent any client-emitted Socket.IO events from triggering protected operations.
    socket.onAny((eventName, ...args) => {
      const ack = args[args.length - 1];
      if (typeof ack === "function") {
        ack({
          success: false,
          message: socket.isAuthenticated
            ? `Socket event "${eventName}" is not supported`
            : "Authentication required for protected operations",
        });
      }
    });

    socket.on("disconnect", () => {
      console.log(`Socket disconnected: ${clientLabel}`);
    });
  });

  return io;
}

function emitDeliveryUpdate(data) {
  if (io) {
    io.emit("delivery:update", data);
  }
}

function emitTrackingUpdate(data) {
  if (io) {
    io.emit("tracking:update", data);
  }
}

module.exports = {
  initializeSocket,
  emitDeliveryUpdate,
  emitTrackingUpdate,
};
