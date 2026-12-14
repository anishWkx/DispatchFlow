const request = require("supertest");

jest.mock("../config/db", () => ({
  execute: jest.fn(),
}));

jest.mock("bcrypt", () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

jest.mock("../queues/deliveryQueue", () => ({
  deliveryQueue: {
    add: jest.fn(),
    getJob: jest.fn(),
    getWaitingCount: jest.fn(),
    getActiveCount: jest.fn(),
    getFailedCount: jest.fn(),
    getDelayedCount: jest.fn(),
    getJobs: jest.fn(),
  },
}));

jest.mock("../data/driverManager", () => ({
  getDrivers: jest.fn(),
}));

jest.mock("../realtime/socket", () => ({
  emitDeliveryUpdate: jest.fn(),
}));

const pool = require("../config/db");
const bcrypt = require("bcrypt");
const { deliveryQueue } = require("../queues/deliveryQueue");
const { getDrivers } = require("../data/driverManager");
const app = require("../app");

describe("DispatchFlow Public Access & Security Integration", () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = "integration-test-secret";
  });

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalSecret;
    }
  });

  test("1. Unauthenticated visitors can access public dashboard health and overview endpoints", async () => {
    const healthRes = await request(app).get("/api/health");
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.body.status).toBe("healthy");

    pool.execute
      .mockResolvedValueOnce([[{ total: 1 }], []])
      .mockResolvedValueOnce([
        [
          {
            id: 1,
            pickup: "VIT-AP Campus",
            dropoff: "Namburu",
            priority: "normal",
            status: "delivered",
            driver_id: 2,
            created_at: "2026-11-24T10:00:00Z",
            completed_at: "2026-11-24T10:20:00Z",
          },
        ],
        [],
      ]);

    deliveryQueue.getJob.mockResolvedValueOnce(null);

    const listRes = await request(app).get("/api/deliveries");
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.success).toBe(true);
    expect(listRes.body.deliveries).toHaveLength(1);
  });

  test("2 & 10. Unauthenticated visitors retrieve only approved delivery fields (sensitive fields stripped)", async () => {
    pool.execute
      .mockResolvedValueOnce([[{ total: 1 }], []])
      .mockResolvedValueOnce([
        [
          {
            id: 11,
            pickup: "VIT-AP Campus",
            dropoff: "Mangalagiri",
            priority: "high",
            status: "in_transit",
            driver_id: 1,
            created_at: "2026-11-24T10:00:00Z",
            completed_at: null,
            customerPhone: "+91-9999999999",
            customerEmail: "private@example.com",
            customerAddress: "Private Apartment 4B",
            password_hash: "$2b$12$secret",
            jwtToken: "secret-jwt",
          },
        ],
        [],
      ]);

    deliveryQueue.getJob.mockResolvedValueOnce({
      id: "delivery-11",
      progress: { percentage: 75, stage: "In transit" },
      returnvalue: {
        status: "delivered",
        deliveryId: 11,
        driverId: 1,
        driverName: "Ravi",
        password_hash: "leaked",
        customerEmail: "leaked@example.com",
      },
      failedReason: null,
      getState: jest.fn().mockResolvedValue("active"),
    });

    const listRes = await request(app).get("/api/deliveries");
    expect(listRes.statusCode).toBe(200);

    const delivery = listRes.body.deliveries[0];
    expect(delivery.id).toBe(11);
    expect(delivery.pickup).toBe("VIT-AP Campus");
    expect(delivery.dropoff).toBe("Mangalagiri");
    expect(delivery.customerPhone).toBeUndefined();
    expect(delivery.customerEmail).toBeUndefined();
    expect(delivery.customerAddress).toBeUndefined();
    expect(delivery.password_hash).toBeUndefined();
    expect(delivery.jwtToken).toBeUndefined();
    expect(delivery.result.password_hash).toBeUndefined();
    expect(delivery.result.customerEmail).toBeUndefined();

    // Also verify single-delivery detail endpoint strips sensitive fields
    pool.execute
      .mockResolvedValueOnce([
        [
          {
            id: 11,
            pickup: "VIT-AP Campus",
            dropoff: "Mangalagiri",
            priority: "high",
            status: "in_transit",
            driver_id: 1,
            created_at: "2026-11-24T10:00:00Z",
            completed_at: null,
            customerPhone: "+91-9999999999",
            customerEmail: "private@example.com",
          },
        ],
        [],
      ])
      .mockResolvedValueOnce([
        [
          {
            assignedAt: "2026-11-24T10:01:00Z",
            pickedUpAt: "2026-11-24T10:05:00Z",
            inTransitAt: "2026-11-24T10:10:00Z",
            deliveredAt: null,
            internalSecret: "do-not-expose",
          },
        ],
        [],
      ]);

    deliveryQueue.getJob.mockResolvedValueOnce(null);

    const detailRes = await request(app).get("/api/deliveries/11");
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.body.delivery.customerPhone).toBeUndefined();
    expect(detailRes.body.delivery.customerEmail).toBeUndefined();
    expect(detailRes.body.delivery.timeline.internalSecret).toBeUndefined();
  });

  test("3 & 10. Unauthenticated visitors retrieve only approved driver fields", async () => {
    getDrivers.mockResolvedValueOnce([
      {
        id: 1,
        name: "Ravi",
        location: "VIT-AP Campus",
        status: "available",
        deliveriesCompleted: 5,
        avgSpeedKmph: 34,
        pickupDelaySeconds: 90,
        phone: "+91-9876543210",
        email: "ravi@private.com",
        licenseNumber: "AP-SECRET-123",
        password_hash: "hash",
      },
    ]);

    const res = await request(app).get("/api/drivers");
    expect(res.statusCode).toBe(200);
    expect(res.body.drivers).toHaveLength(1);
    expect(res.body.drivers[0]).toEqual({
      id: 1,
      name: "Ravi",
      location: "VIT-AP Campus",
      status: "available",
      deliveriesCompleted: 5,
      avgSpeedKmph: 34,
      pickupDelaySeconds: 90,
    });
    expect(res.body.drivers[0].phone).toBeUndefined();
    expect(res.body.drivers[0].email).toBeUndefined();
    expect(res.body.drivers[0].licenseNumber).toBeUndefined();
    expect(res.body.drivers[0].password_hash).toBeUndefined();
  });

  test("4. Unauthenticated visitors can retrieve summary and ETA analytics", async () => {
    deliveryQueue.getWaitingCount.mockResolvedValueOnce(2);
    deliveryQueue.getActiveCount.mockResolvedValueOnce(1);
    deliveryQueue.getFailedCount.mockResolvedValueOnce(0);
    deliveryQueue.getDelayedCount.mockResolvedValueOnce(0);
    pool.execute.mockResolvedValueOnce([[{ total: 4 }], []]);
    deliveryQueue.getJobs.mockResolvedValueOnce([]);

    const summaryRes = await request(app).get("/api/deliveries/analytics/summary");
    expect(summaryRes.statusCode).toBe(200);
    expect(summaryRes.body.analytics.completed).toBe(4);

    pool.execute.mockResolvedValueOnce([
      [
        {
          deliveryId: 1,
          pickup: "VIT-AP Campus",
          dropoff: "Namburu",
          driverName: "Ravi",
          predictedEtaSeconds: 600,
          baselineEtaSeconds: 680,
          simulatedEtaSeconds: 610,
          deliveredAt: "2026-11-24T10:20:00Z",
          driverPhone: "+91-0000000000",
        },
      ],
      [],
    ]);

    const etaRes = await request(app).get("/api/deliveries/analytics/eta");
    expect(etaRes.statusCode).toBe(200);
    expect(etaRes.body.analytics.evaluatedDeliveries).toBe(1);
    expect(etaRes.body.comparisons[0].driverPhone).toBeUndefined();
  });

  test("5. Unauthenticated users cannot create deliveries", async () => {
    const res = await request(app).post("/api/deliveries").send({
      pickup: "VIT-AP Campus",
      dropoff: "Namburu",
      priority: "high",
    });

    expect(res.statusCode).toBe(401);
    expect(res.body.success).toBe(false);
    expect(pool.execute).not.toHaveBeenCalled();
  });

  test("6. Unauthenticated users cannot update or delete deliveries", async () => {
    const putRes = await request(app).put("/api/deliveries/1").send({ status: "delivered" });
    const patchRes = await request(app).patch("/api/deliveries/1").send({ priority: "high" });
    const deleteRes = await request(app).delete("/api/deliveries/1");

    expect(putRes.statusCode).toBe(401);
    expect(patchRes.statusCode).toBe(401);
    expect(deleteRes.statusCode).toBe(401);
  });

  test("7. Unauthenticated users cannot assign, release, or mutate drivers", async () => {
    const assignRes = await request(app).post("/api/drivers/assign").send({ deliveryId: 1 });
    const releaseRes = await request(app).post("/api/drivers/release").send({ driverId: 1 });
    const statusRes = await request(app).patch("/api/drivers/1").send({ status: "available" });
    const deleteRes = await request(app).delete("/api/drivers/1");

    expect(assignRes.statusCode).toBe(401);
    expect(releaseRes.statusCode).toBe(401);
    expect(statusRes.statusCode).toBe(401);
    expect(deleteRes.statusCode).toBe(401);
  });

  test("8 & 9. Admin and Operator authentication and role-based authorization remain functional", async () => {
    // Login as Admin
    pool.execute.mockResolvedValueOnce([
      [
        {
          id: 1,
          name: "Admin User",
          email: "admin@dispatchflow.com",
          password_hash: "hashed",
          role: "admin",
        },
      ],
      [],
    ]);
    bcrypt.compare.mockResolvedValueOnce(true);

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@dispatchflow.com", password: "password123" });

    expect(adminLogin.statusCode).toBe(200);
    expect(adminLogin.body.user.role).toBe("admin");
    const adminToken = adminLogin.body.token;

    // Login as Operator
    pool.execute.mockResolvedValueOnce([
      [
        {
          id: 2,
          name: "Operator User",
          email: "operator@dispatchflow.com",
          password_hash: "hashed",
          role: "operator",
        },
      ],
      [],
    ]);
    bcrypt.compare.mockResolvedValueOnce(true);

    const operatorLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "operator@dispatchflow.com", password: "password123" });

    expect(operatorLogin.statusCode).toBe(200);
    expect(operatorLogin.body.user.role).toBe("operator");
    const operatorToken = operatorLogin.body.token;

    // Both Admin and Operator can create deliveries
    pool.execute.mockResolvedValueOnce([{ insertId: 201 }, []]);
    deliveryQueue.add.mockResolvedValueOnce({ id: "delivery-201", data: { deliveryId: 201 } });

    const adminCreate = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ pickup: "VIT-AP Campus", dropoff: "Namburu", priority: "high" });
    expect(adminCreate.statusCode).toBe(201);

    pool.execute.mockResolvedValueOnce([{ insertId: 202 }, []]);
    deliveryQueue.add.mockResolvedValueOnce({ id: "delivery-202", data: { deliveryId: 202 } });

    const operatorCreate = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${operatorToken}`)
      .send({ pickup: "Namburu", dropoff: "Mangalagiri", priority: "normal" });
    expect(operatorCreate.statusCode).toBe(201);

    // Non-authorized role (e.g., driver) is rejected with 403
    pool.execute.mockResolvedValueOnce([
      [
        {
          id: 3,
          name: "Driver Account",
          email: "driver@dispatchflow.com",
          password_hash: "hashed",
          role: "driver",
        },
      ],
      [],
    ]);
    bcrypt.compare.mockResolvedValueOnce(true);

    const driverLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "driver@dispatchflow.com", password: "password123" });

    const driverCreate = await request(app)
      .post("/api/deliveries")
      .set("Authorization", `Bearer ${driverLogin.body.token}`)
      .send({ pickup: "VIT-AP Campus", dropoff: "Namburu", priority: "low" });
    expect(driverCreate.statusCode).toBe(403);
  });
});
