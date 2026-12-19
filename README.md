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
2. Click **Sign in** (top bar) or **Sign in to dispatch** (sidebar).
3. Click **Register**, enter your name, email, and a password (at least 8 characters) to create an **Operator** account, and sign in.
4. On the **Overview** page, open the **Dispatch** tab in the right-hand operations rail to pick a **Pickup hub**, **Drop-off hub** (must be different), and **Priority** (`high`, `normal`, or `low`), then click **Create delivery**.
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
- **Unified CORS Policy:** Express and Socket.IO share a single origin allowlist in `server/config/cors.js` with `credentials: true`, wildcard (`*`) rejection, and handshake-level enforcement (`allowRequest`) across both HTTP polling and WebSocket upgrades. Additional origins can be configured via the comma-separated `CORS_ORIGINS` environment variable.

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

### 7. Delivery Timeline, Fleet Map & Real-Time Console
- True-black obsidian dark theme and matching light theme with shared CSS design tokens.
- Split operations console with a tabbed right-hand rail (**Active** · **Dispatch** · **Drivers**), compact KPI strip, and full-width recent deliveries table synced with map selection.
- Slide-over **Delivery Inspector** drawer with **Timeline** and **ML Ranking** tabs, plus CSV export, search/date/status/priority filters, skeleton loading states, toast notifications, and live Socket.IO status pills (`Observer live` / `Socket live` / `Syncing` / `Offline`).
- Interactive Leaflet fleet command map using keyless OpenStreetMap tiles graded for dark/light mode, OSRM road geometry, inline SVG vehicle markers with live pulse rings, auto-fit bounds, and a selected-job telemetry dock.
- Persist delivery lifecycle timestamps (`assigned`, `picked_up`, `in_transit`, `delivered`) and stream updates in real time via Socket.IO (`polling` + `websocket` transports).

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React 19, Vite, JavaScript, CSS, Lucide React |
| Mapping & Routing | Leaflet, React-Leaflet, OpenStreetMap tiles, OSRM |
| Backend | Node.js, Express.js |
| Database | MySQL, TiDB Cloud |
| Queue Processing | BullMQ, Redis |
| Authentication & Security | JWT, bcrypt, shared Express/Socket.IO CORS allowlist |
| Real-Time Communication | Socket.IO (HTTP polling + WebSocket upgrade) |
| Machine Learning | TensorFlow.js |
| Data Visualization | Interactive SVG charts with hover tooltips |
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

The tests cover API endpoints, authentication, authorization middleware, Express and Socket.IO CORS enforcement (including polling preflight and WebSocket upgrades), delivery processing, driver management, tracking, analytics, and error handling.

### Test Results

| Metric | Result |
|---|---:|
| Test Suites | 14 passed |
| Automated Tests | 92 passed |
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

Optional backend environment variable:
- `CORS_ORIGINS` — comma-separated list of additional allowed browser origins (defaults already include `https://dispatch-flow-six.vercel.app`, `https://dispatch-flow-git-main-anish-and-team.vercel.app`, and `http://localhost:5173`–`5175`; wildcard `*` entries are ignored).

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

Optional frontend environment variable:
- `VITE_API_URL` (in `client/.env.local`) — backend API base URL. When unset, the client defaults to `https://dispatchflow-as2e.onrender.com`.

Frontend verification commands:

```bash
npm --prefix client run build
npm --prefix client run lint
```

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
│   ├── index.html
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   ├── dispatchMap.jsx
│   │   └── DispatchMap.css
│   └── package.json
│
├── shared/
│   └── locations.json
│
├── server/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   │   ├── cors.js
│   │   └── db.js
│   ├── data/
│   ├── middleware/
│   │   └── authMiddleware.js
│   ├── ml/
│   ├── realtime/
│   │   └── socket.js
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
│       ├── cors.test.js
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