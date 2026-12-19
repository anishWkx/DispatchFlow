const http = require("http");
const crypto = require("crypto");
const request = require("supertest");

jest.mock("../routes/authRoutes", () => require("express").Router());
jest.mock("../routes/deliveryRoutes", () => {
  const router = require("express").Router();
  router.get("/", (req, res) => res.json({ success: true, deliveries: [] }));
  return router;
});
jest.mock("../routes/driverRoutes", () => require("express").Router());

const app = require("../app");
const {
  DEFAULT_ALLOWED_ORIGINS,
  allowSocketRequest,
  getAllowedOrigins,
  isOriginAllowed,
  normalizeOrigin,
} = require("../config/cors");
const { initializeSocket } = require("../realtime/socket");

function performWebSocketHandshake(port, path, origin) {
  return new Promise((resolve, reject) => {
    const headers = {
      Connection: "Upgrade",
      Upgrade: "websocket",
      "Sec-WebSocket-Version": "13",
      "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"),
    };

    if (origin) {
      headers.Origin = origin;
    }

    const req = http.request({
      hostname: "127.0.0.1",
      port,
      path,
      method: "GET",
      headers,
    });

    req.on("upgrade", (res, socket) => {
      socket.destroy();
      resolve({ statusCode: res.statusCode, headers: res.headers });
    });

    req.on("response", (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        body += chunk;
      });
      res.on("end", () => {
        resolve({ statusCode: res.statusCode, headers: res.headers, body });
      });
    });

    req.on("error", reject);
    req.end();
  });
}

describe("CORS Policy & Socket.IO Handshake Security", () => {
  const originalCorsOrigins = process.env.CORS_ORIGINS;
  let httpServer;
  let io;
  let port;

  beforeEach(async () => {
    delete process.env.CORS_ORIGINS;
    httpServer = http.createServer();
    io = initializeSocket(httpServer);

    await new Promise((resolve) => {
      httpServer.listen(0, "127.0.0.1", () => {
        port = httpServer.address().port;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await io.close();
    await new Promise((resolve) => httpServer.close(resolve));
    if (originalCorsOrigins === undefined) {
      delete process.env.CORS_ORIGINS;
    } else {
      process.env.CORS_ORIGINS = originalCorsOrigins;
    }
  });

  test("normalizeOrigin trims whitespace and trailing slashes", () => {
    expect(normalizeOrigin("  https://dispatch-flow-six.vercel.app/// ")).toBe(
      "https://dispatch-flow-six.vercel.app"
    );
    expect(normalizeOrigin(undefined)).toBe("");
    expect(normalizeOrigin("")).toBe("");
  });

  test("getAllowedOrigins merges CORS_ORIGINS and ignores wildcards and blanks", () => {
    expect(getAllowedOrigins()).toEqual(DEFAULT_ALLOWED_ORIGINS);

    process.env.CORS_ORIGINS =
      " https://preview.dispatchflow.app/ , * , , http://localhost:4173 ";

    const allowed = getAllowedOrigins();
    expect(allowed).toContain("https://dispatch-flow-six.vercel.app");
    expect(allowed).toContain("https://preview.dispatchflow.app");
    expect(allowed).toContain("http://localhost:4173");
    expect(allowed).not.toContain("*");
  });

  test("isOriginAllowed and allowSocketRequest handle allowed, missing, and disallowed origins", () => {
    expect(isOriginAllowed(undefined)).toBe(true);
    expect(isOriginAllowed("")).toBe(true);
    expect(isOriginAllowed("https://dispatch-flow-six.vercel.app")).toBe(true);
    expect(isOriginAllowed("https://dispatch-flow-six.vercel.app/")).toBe(true);
    expect(isOriginAllowed("https://evil.example.com")).toBe(false);

    const missingHeadersCb = jest.fn();
    allowSocketRequest({}, missingHeadersCb);
    expect(missingHeadersCb).toHaveBeenCalledWith(null, true);

    const disallowedCb = jest.fn();
    allowSocketRequest(
      { headers: { origin: "https://evil.example.com" } },
      disallowedCb
    );
    expect(disallowedCb).toHaveBeenCalledWith(
      "Origin not allowed by CORS",
      false
    );
  });

  test("Express allows production frontend origin with credentials and omits header for disallowed origins", async () => {
    const allowedRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://dispatch-flow-six.vercel.app");

    expect(allowedRes.statusCode).toBe(200);
    expect(allowedRes.headers["access-control-allow-origin"]).toBe(
      "https://dispatch-flow-six.vercel.app"
    );
    expect(allowedRes.headers["access-control-allow-credentials"]).toBe("true");

    const preflightRes = await request(app)
      .options("/api/deliveries")
      .set("Origin", "https://dispatch-flow-six.vercel.app")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "Authorization,Content-Type");

    expect(preflightRes.statusCode).toBe(204);
    expect(preflightRes.headers["access-control-allow-origin"]).toBe(
      "https://dispatch-flow-six.vercel.app"
    );
    expect(preflightRes.headers["access-control-allow-credentials"]).toBe("true");
    expect(preflightRes.headers["access-control-allow-headers"]).toContain(
      "Authorization"
    );

    const blockedRes = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");

    expect(blockedRes.statusCode).toBe(200);
    expect(blockedRes.headers["access-control-allow-origin"]).toBeUndefined();
    expect(blockedRes.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  test("Socket.IO polling and preflight allow production origin and reject disallowed origin", async () => {
    const allowedPolling = await request(httpServer)
      .get("/socket.io/?EIO=4&transport=polling")
      .set("Origin", "https://dispatch-flow-six.vercel.app");

    expect(allowedPolling.statusCode).toBe(200);
    expect(allowedPolling.headers["access-control-allow-origin"]).toBe(
      "https://dispatch-flow-six.vercel.app"
    );
    expect(allowedPolling.headers["access-control-allow-credentials"]).toBe("true");
    expect(allowedPolling.text).toContain('"upgrades":["websocket"]');

    const preflight = await request(httpServer)
      .options("/socket.io/?EIO=4&transport=polling")
      .set("Origin", "https://dispatch-flow-six.vercel.app")
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "Content-Type,Authorization");

    expect(preflight.statusCode).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(
      "https://dispatch-flow-six.vercel.app"
    );
    expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
    expect(preflight.headers["access-control-allow-methods"]).toBe("GET,POST");
    expect(preflight.headers["access-control-allow-headers"]).toBe(
      "Content-Type,Authorization"
    );

    const disallowedPolling = await request(httpServer)
      .get("/socket.io/?EIO=4&transport=polling")
      .set("Origin", "https://evil.example.com");

    expect(disallowedPolling.statusCode).toBe(403);
    expect(disallowedPolling.headers["access-control-allow-origin"]).toBeUndefined();
    expect(disallowedPolling.text).not.toContain('"sid"');

    const noOriginPolling = await request(httpServer).get(
      "/socket.io/?EIO=4&transport=polling"
    );
    expect(noOriginPolling.statusCode).toBe(200);
    expect(noOriginPolling.text).toContain('"sid"');
  });

  test("Socket.IO WebSocket upgrade allows production origin and rejects disallowed origin", async () => {
    const allowedUpgrade = await performWebSocketHandshake(
      port,
      "/socket.io/?EIO=4&transport=websocket",
      "https://dispatch-flow-six.vercel.app"
    );

    expect(allowedUpgrade.statusCode).toBe(101);
    expect(allowedUpgrade.headers["access-control-allow-origin"]).toBe(
      "https://dispatch-flow-six.vercel.app"
    );
    expect(allowedUpgrade.headers["access-control-allow-credentials"]).toBe("true");

    const disallowedUpgrade = await performWebSocketHandshake(
      port,
      "/socket.io/?EIO=4&transport=websocket",
      "https://evil.example.com"
    );

    expect(disallowedUpgrade.statusCode).toBe(400);
    expect(disallowedUpgrade.headers["access-control-allow-origin"]).toBeUndefined();
    expect(disallowedUpgrade.body).toBe("Origin not allowed by CORS");
  });
});
