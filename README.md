# DispatchFlow — Intelligent Delivery Dispatch & ETA Analytics

[![Backend Tests](https://github.com/anishWkx/DispatchFlow/actions/workflows/tests.yml/badge.svg)](https://github.com/anishWkx/DispatchFlow/actions/workflows/tests.yml)

DispatchFlow is a full-stack delivery dispatch platform that combines asynchronous job processing, intelligent driver recommendations, ETA predictions, and delivery analytics.

It manages the delivery lifecycle from order creation to completion, providing visibility into driver assignment decisions, delivery progress, and estimated delivery times.

## 🚀 Live Links (Public Demo & Authorization)

DispatchFlow supports both **instant public exploration** and **authenticated dispatch operations**:

| Mode | Link | What You Can Do |
|---|---|---|
| **Public Demo (No Login Required)** | https://dispatch-flow-six.vercel.app | Explore live queue metrics, deliveries, driver fleet, Leaflet fleet map, delivery timelines, and ML ETA analytics directly from the production database. |
| **Authorized Dispatch (Sign In / Register)** | https://dispatch-flow-six.vercel.app *(click **Sign in**)* | Sign in as an **Admin** or **Operator** (or register a new Operator account) to create deliveries, trigger BullMQ processing, and watch live driver assignment & GPS tracking. |
| **Backend API** | https://dispatchflow-as2e.onrender.com | Express.js + Socket.IO API server |
| **API Health Check** | https://dispatchflow-as2e.onrender.com/api/health | Public service health endpoint |
| **GitHub Repository** | https://github.com/anishWkx/DispatchFlow | Source code and CI workflows |

### How to Create Deliveries in the Live Demo (Authorized Mode)

1. Open the live dashboard: https://dispatch-flow-six.vercel.app
2. Click **Sign in** (top bar) or **Operator / Admin sign in** (sidebar).
3. Click **Register**, enter your name, email, and a password (at least 8 characters) to create an **Operator** account, and sign in.
4. On the **Overview** page, use **Create a delivery** to pick a **Pickup location**, **Drop-off location**, and **Priority** (`high`, `normal`, or `low`).
5. Watch the live lifecycle update in real time via Socket.IO: BullMQ worker queuing → TensorFlow.js ML driver recommendation & assignment → simulated OSRM road GPS tracking on the map → updated ETA analytics.

### Public Read-Only API Endpoints (No Login Required)

- **Recent Deliveries:** https://dispatchflow-as2e.onrender.com/api/deliveries
- **Driver Fleet:** https://dispatchflow-as2e.onrender.com/api/drivers
- **Queue Analytics Summary:** https://dispatchflow-as2e.onrender.com/api/deliveries/analytics/summary
- **ML ETA Analytics:** https://dispatchflow-as2e.onrender.com/api/deliveries/analytics/eta

### Authorization & Security Model

- **Public Read-Only (`GET`):** Dashboard, delivery list/details, driver availability, queue summary, and ETA analytics endpoints are accessible without a token and expose only sanitized, non-sensitive operational fields.
- **Protected Write Operations (`POST` / `PUT` / `PATCH` / `DELETE`):** Creating deliveries (`POST /api/deliveries`) and state-changing operations require a valid JWT (`Authorization: Bearer <token>`) and an `admin` or `operator` role.
- **Role Safety:** Public registration (`POST /api/auth/register`) assigns the `operator` role only; unauthenticated Socket.IO clients operate in read-only observer mode and cannot trigger protected server operations.

## ✨ Features

### 1. Delivery Management
- Create and manage delivery requests.
- Track delivery status and priority.
- Search and filter deliveries.
- View delivery details and assignment history.

### 2. Asynchronous Job Processing
- BullMQ and Redis-powered delivery queue.
- Priority-based job processing.
- Automatic retries with exponential backoff.
- Background worker for delivery assignment and processing.

### 3. Public Access, Authentication & Persistence
- Public read-only dashboard access with sanitized API responses (no login required to explore).
- JWT-based authentication and bcrypt password hashing for authorized operators and admins.
- Role-based authorization (`admin` and `operator`) enforced on delivery creation and mutation endpoints.
- Read-only Socket.IO observer support with client event blocking for unauthenticated connections.
- MySQL/TiDB Cloud database integration for persistent users, drivers, deliveries, and assignment records.

### 4. Intelligent Driver Recommendations
- Evaluates available drivers using delivery-related factors.
- Predicts ETA for candidate drivers.
- Ranks drivers based on predicted delivery time.
- Displays recommendation factors such as:
  - Driver average speed
  - Pickup delay
  - Driver-to-pickup distance
  - Pickup-to-destination distance
  - Traffic multiplier
- Stores recommendation snapshots for historical traceability.

### 5. Machine Learning ETA Prediction
- TensorFlow.js-based neural network model.
- Uses delivery distance, driver speed, pickup delay, and traffic-related features.
- Generates ETA predictions for candidate driver assignments.
- Includes comparison against a baseline estimate.

### 6. ETA Analytics
- Compare predicted ETA with simulated delivery duration.
- View prediction errors and baseline comparisons.
- Track MAE and RMSE metrics.
- Analyze model predictions through the dashboard.

### 7. Delivery Timeline & Real-Time Updates
- Track assignment, pickup, transit, and delivery milestones.
- Persist delivery lifecycle timestamps.
- Display delivery progress in the dashboard.
- Support real-time updates using Socket.IO.

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Node.js, Express.js |
| Database | MySQL, TiDB Cloud |
| Queue Processing | BullMQ, Redis |
| Authentication | JWT, bcrypt |
| Real-Time Communication | Socket.IO |
| Machine Learning | TensorFlow.js |
| Data Visualization | Recharts |
| Testing | Jest, Supertest |
| CI/CD | GitHub Actions |
| Frontend Deployment | Vercel |
| Backend Deployment | Render |

## 🏗️ System Architecture

1. A user creates a delivery request through the React frontend.
2. The Express backend validates the request and stores delivery information in MySQL.
3. The delivery job is added to the BullMQ queue using Redis.
4. A background worker processes queued deliveries according to priority.
5. The system evaluates available drivers and generates recommendations.
6. A suitable driver is assigned and the delivery progresses through its lifecycle.
7. ETA predictions and delivery analytics are generated.
8. Socket.IO communicates real-time delivery updates to the frontend.

## 🧪 Testing & Code Coverage

DispatchFlow includes an automated backend testing suite built using **Jest and Supertest**.

The tests cover API endpoints, authentication, authorization middleware, delivery processing, driver management, tracking, analytics, and error handling.

### Test Results

| Metric | Result |
|---|---:|
| Test Suites | 13 passed |
| Automated Tests | 85 passed |
| Statement Coverage | 100% |
| Branch Coverage | 100% |
| Function Coverage | 100% |
| Line Coverage | 100% |

### Run Tests Locally

From the project root:

```bash
# Run all backend tests
npm test

# Run tests with coverage report
npm test -- --coverage
```

## ⚙️ Continuous Integration

DispatchFlow uses **GitHub Actions** to automate backend testing.

- Runs automatically on pushes to `main`.
- Runs on pull requests targeting `main`.
- Installs dependencies using `npm ci`.
- Executes the Jest test suite with coverage reporting.
- Uses Node.js 24.

[View GitHub Actions Workflows](https://github.com/anishWkx/DispatchFlow/actions)

## ⚙️ Local Setup & Installation

### Prerequisites

- Node.js 24
- npm
- MySQL-compatible database
- Redis instance

### 1. Clone the Repository

```bash
git clone https://github.com/anishWkx/DispatchFlow.git
cd DispatchFlow
```

### 2. Install Backend Dependencies

```bash
npm install
```

Configure the required database, Redis, and authentication environment variables for your local setup.

### 3. Start the Backend

From the project root:

```bash
npm run dev
```

The backend runs on the configured server port.

### 4. Install Frontend Dependencies

Open another terminal:

```bash
cd client
npm install
```

### 5. Start the Frontend

```bash
npm run dev
```

The frontend and backend will now run locally.

## ☁️ Deployment

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | TiDB Cloud |
| Redis Queue | Upstash Redis |

## 📁 Project Structure

```text
DispatchFlow/
├── .github/
│   └── workflows/
│       └── tests.yml
│
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── dispatchMap.jsx
│   └── package.json
│
├── server/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   ├── data/
│   ├── ml/
│   ├── routes/
│   ├── utils/
│   │   └── sanitizePublicFields.js
│   ├── workers/
│   └── tests/
│       ├── analytics.test.js
│       ├── app.test.js
│       ├── auth.test.js
│       ├── authErrors.test.js
│       ├── authMiddleware.test.js
│       ├── delivery.test.js
│       ├── deliveryList.test.js
│       ├── deliveryQueueFailure.test.js
│       ├── driver.test.js
│       ├── health.test.js
│       ├── publicAccessSecurity.test.js
│       ├── socket.test.js
│       └── tracking.test.js
│
├── package.json
├── package-lock.json
└── README.md
```

## 🔮 Future Improvements

- Train ETA models using real historical delivery data.
- Integrate live traffic information.
- Improve ETA accuracy through continuous model evaluation.
- Introduce delivery delay and risk alerts.
- Expand driver availability and route optimization.

## 👨‍💻 Author

**Anish Bhaktula**

- GitHub: https://github.com/anishWkx
- LinkedIn: https://www.linkedin.com/in/anish-bhaktula-b3b307286/

---

*DispatchFlow — Making delivery dispatch smarter through automation, intelligent recommendations, and predictive analytics.*