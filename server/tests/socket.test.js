const http = require("http");
const jwt = require("jsonwebtoken");
const {
  initializeSocket,
  emitDeliveryUpdate,
  emitTrackingUpdate,
} = require("../realtime/socket");

describe("DispatchFlow Socket.IO Security & Real-Time Updates", () => {
  let httpServer;
  let io;
  let middleware;
  let connectionHandler;
  const originalSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = "socket-test-secret";
    httpServer = http.createServer();
    io = initializeSocket(httpServer);

    middleware = io._nsps.get("/")._fns[0];
    connectionHandler = io.listeners("connection")[0];
  });

  afterEach(async () => {
    await io.close();
    httpServer.close();
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  test("should allow unauthenticated visitors as read-only public observers", (done) => {
    const socket = { handshake: { auth: {} } };

    middleware(socket, (err) => {
      expect(err).toBeUndefined();
      expect(socket.isAuthenticated).toBe(false);
      expect(socket.user).toBeNull();
      done();
    });
  });

  test("should reject connection when token is provided without JWT_SECRET", (done) => {
    delete process.env.JWT_SECRET;
    const socket = { handshake: { auth: { token: "some-token" } } };

    middleware(socket, (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toBe("Authentication service is not configured");
      done();
    });
  });

  test("should reject connection with invalid JWT", (done) => {
    const socket = { handshake: { auth: { token: "invalid-token" } } };

    middleware(socket, (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toBe("Invalid or expired authentication token");
      done();
    });
  });

  test("should authenticate connection with valid JWT", (done) => {
    const token = jwt.sign(
      { userId: 7, email: "admin@dispatchflow.com", role: "admin" },
      process.env.JWT_SECRET,
      { expiresIn: "1h", issuer: "dispatchflow-api" }
    );

    const socket = { handshake: { auth: { token } } };

    middleware(socket, (err) => {
      expect(err).toBeUndefined();
      expect(socket.isAuthenticated).toBe(true);
      expect(socket.user).toEqual({
        userId: 7,
        email: "admin@dispatchflow.com",
        role: "admin",
      });
      done();
    });
  });

  test("should authenticate operator JWT and reject expired JWT", (done) => {
    const operatorToken = jwt.sign(
      { userId: 12, email: "operator@dispatchflow.com", role: "operator" },
      process.env.JWT_SECRET,
      { expiresIn: "1h", issuer: "dispatchflow-api" }
    );

    const expiredToken = jwt.sign(
      { userId: 12, email: "operator@dispatchflow.com", role: "operator" },
      process.env.JWT_SECRET,
      { expiresIn: -10, issuer: "dispatchflow-api" }
    );

    const opSocket = { handshake: { auth: { token: operatorToken } } };
    middleware(opSocket, (err) => {
      expect(err).toBeUndefined();
      expect(opSocket.isAuthenticated).toBe(true);
      expect(opSocket.user).toEqual({
        userId: 12,
        email: "operator@dispatchflow.com",
        role: "operator",
      });

      const expiredSocket = { handshake: { auth: { token: expiredToken } } };
      middleware(expiredSocket, (expiredErr) => {
        expect(expiredErr).toBeInstanceOf(Error);
        expect(expiredErr.message).toBe("Invalid or expired authentication token");
        done();
      });
    });
  });

  test("should block client-emitted events on both public and authenticated sockets", () => {
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});

    try {
      const listeners = {};
      let anyHandler;

      const publicSocket = {
        id: "pub-1",
        isAuthenticated: false,
        user: null,
        onAny: (fn) => {
          anyHandler = fn;
        },
        on: (event, fn) => {
          listeners[event] = fn;
        },
      };

      connectionHandler(publicSocket);

      const ack = jest.fn();
      anyHandler("delivery:create", { pickup: "A", dropoff: "B" }, ack);
      expect(ack).toHaveBeenCalledWith({
        success: false,
        message: "Authentication required for protected operations",
      });

      // Also verify ack-less emit and disconnect don't throw
      anyHandler("driver:assign", {});
      listeners.disconnect();

      // Authenticated socket unsupported event
      let authAnyHandler;
      const authListeners = {};
      const authSocket = {
        id: "auth-1",
        isAuthenticated: true,
        user: { userId: 1 },
        onAny: (fn) => {
          authAnyHandler = fn;
        },
        on: (event, fn) => {
          authListeners[event] = fn;
        },
      };

      connectionHandler(authSocket);
      const authAck = jest.fn();
      authAnyHandler("admin:reset", authAck);
      expect(authAck).toHaveBeenCalledWith({
        success: false,
        message: 'Socket event "admin:reset" is not supported',
      });
      authListeners.disconnect();
    } finally {
      logSpy.mockRestore();
    }
  });

  test("should emit delivery and tracking updates safely", () => {
    const emitSpy = jest.spyOn(io, "emit");

    emitDeliveryUpdate({ deliveryId: 1, status: "pending" });
    emitTrackingUpdate({ deliveryId: 1, latitude: 16.5, longitude: 80.5 });

    expect(emitSpy).toHaveBeenCalledWith("delivery:update", {
      deliveryId: 1,
      status: "pending",
    });
    expect(emitSpy).toHaveBeenCalledWith("tracking:update", {
      deliveryId: 1,
      latitude: 16.5,
      longitude: 80.5,
    });
  });

  test("should safely ignore emits when Socket.IO is not initialized", () => {
    jest.resetModules();
    const freshSocket = require("../realtime/socket");

    expect(() =>
      freshSocket.emitDeliveryUpdate({ deliveryId: 1 })
    ).not.toThrow();
    expect(() =>
      freshSocket.emitTrackingUpdate({ deliveryId: 1 })
    ).not.toThrow();
  });

  test("should return non-object values untouched in pickApprovedFields", () => {
    const { pickApprovedFields } = require("../utils/sanitizePublicFields");

    expect(pickApprovedFields(null, ["id"])).toBeNull();
    expect(pickApprovedFields("text", ["id"])).toBe("text");
  });
});
