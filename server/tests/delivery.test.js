const express = require("express");
const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../config/db", () => ({
  execute: jest.fn(),
}));

jest.mock("../queues/deliveryQueue", () => ({
  deliveryQueue: {
    add: jest.fn(),
  },
}));

jest.mock("../realtime/socket", () => ({
  emitDeliveryUpdate: jest.fn(),
}));

const pool = require("../config/db");
const { deliveryQueue } = require("../queues/deliveryQueue");
const deliveryRoutes = require("../routes/deliveryRoutes");

const app = express();
app.use(express.json());
app.use("/api/deliveries", deliveryRoutes);

function createAuthToken(role = "operator") {
  return jwt.sign(
    { userId: 1, email: `${role}@example.com`, role },
    process.env.JWT_SECRET,
    { expiresIn: "1h", issuer: "dispatchflow-api" }
  );
}

describe("DispatchFlow Delivery API", () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = "test-secret";
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  test("should reject creating a delivery without authentication", async () => {
    const response = await request(app)
      .post("/api/deliveries")
      .send({
        pickup: "VIT-AP Campus",
        dropoff: "Mangalagiri",
        priority: "high",
      });

    expect(response.statusCode).toBe(401);
    expect(pool.execute).not.toHaveBeenCalled();
  });

  test("should reject creating a delivery for unauthorized roles", async () => {
    const viewerToken = createAuthToken("viewer");

    const response = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({
        pickup: "VIT-AP Campus",
        dropoff: "Mangalagiri",
        priority: "high",
      });

    expect(response.statusCode).toBe(403);
    expect(pool.execute).not.toHaveBeenCalled();
  });

  test("should reject delivery when pickup and dropoff are missing", async () => {
    const operatorToken = createAuthToken("operator");

    const response = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${operatorToken}`)
      .send({});

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe(
      "Pickup and dropoff are required"
    );
  });

  test("should reject delivery with invalid priority", async () => {
    const operatorToken = createAuthToken("operator");

    const response = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${operatorToken}`)
      .send({
        pickup: "VIT-AP Campus",
        dropoff: "Mangalagiri",
        priority: "urgent",
      });

    expect(response.statusCode).toBe(400);
    expect(response.body.message).toBe(
      "Priority must be high, normal, or low"
    );
  });

  test("should create a delivery successfully for an operator", async () => {
    const operatorToken = createAuthToken("operator");

    pool.execute.mockResolvedValueOnce([
      { insertId: 101 },
      [],
    ]);

    const jobData = {
      deliveryId: 101,
      pickup: "VIT-AP Campus",
      dropoff: "Mangalagiri",
      priority: "high",
    };

    deliveryQueue.add.mockResolvedValueOnce({
      id: "delivery-101",
      data: jobData,
    });

    const response = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${operatorToken}`)
      .send({
        pickup: "VIT-AP Campus",
        dropoff: "Mangalagiri",
        priority: "high",
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.deliveryId).toBe(101);
    expect(deliveryQueue.add).toHaveBeenCalled();
  });

  test("should create a delivery successfully for an admin", async () => {
    const adminToken = createAuthToken("admin");

    pool.execute.mockResolvedValueOnce([
      { insertId: 102 },
      [],
    ]);

    const jobData = {
      deliveryId: 102,
      pickup: "Namburu",
      dropoff: "VIT-AP Campus",
      priority: "normal",
    };

    deliveryQueue.add.mockResolvedValueOnce({
      id: "delivery-102",
      data: jobData,
    });

    const response = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        pickup: "Namburu",
        dropoff: "VIT-AP Campus",
        priority: "normal",
      });

    expect(response.statusCode).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.deliveryId).toBe(102);
  });
});
