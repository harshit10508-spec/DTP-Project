# SmartFarm – Smart Irrigation and Animal Intrusion Detection System

SmartFarm is a full-stack agricultural monitoring and automation web application built with **React.js (Vite)**, **Tailwind CSS**, **Node.js**, **Express.js**, and **MongoDB (Mongoose)**.

It supports **Demo Mode** (simulated IoT sensor telemetry for soil moisture, water pump cycles, and PIR/IR/laser perimeter detection) while keeping a clean, authenticated **Hardware Device API layer** (`/api/device/*`) ready for future **Arduino / ESP8266** microcontroller integration.

---

## Key Features

1. **Authentication & Security**: Farmer registration, login, logout, protected routes, profile & password updates, bcrypt password hashing, and JWT authentication.
2. **Dashboard**: Live overview of current soil moisture, pump status, irrigation mode, weather conditions (temperature, humidity, rainfall probability), water usage, animal intrusion counts, perimeter security status, last irrigation time, recent activity, and Demo Mode indicator.
3. **Soil Moisture Monitoring & History**: Persistent timestamped readings per farm/field/sensor with `dataSource` tagging (`demo` vs `hardware`), min/max/avg summary stats, Dry/Normal/Wet classification, hourly/daily/weekly/monthly charts, date/field/status filters, and CSV/PDF report export.
4. **Irrigation & Water Pump Management**: Automatic & manual modes, configurable min/max moisture thresholds per field, mandatory safety confirmation modal for manual pump activation, accurate pump start/stop timestamps, cycle durations, estimated water consumption, and daily/weekly/monthly summaries.
5. **Animal Intrusion Detection & Farm Security**: Simulated PIR, IR, and Laser sensor events with unique Event IDs (`DET-YYYYMMDD-XXXXXX`), zone monitoring, alarm ON/OFF toggles, alert acknowledgement, daily/weekly/monthly intrusion statistics, and most active zone tracking. *(Note: PIR/IR/laser sensors detect movement/beam interruption only and do not claim animal species identification.)*
6. **Weather Forecast**: OpenWeather API integration via `OPENWEATHER_API_KEY` with graceful fallback estimation if no key is configured, configurable farm location, extended forecast, and irrigation suggestions based on weather + soil moisture.
7. **Notification Centre**: Persistent alerts for low moisture, pump start/stop, animal intrusion, alarm activation, sensor disconnection, and weather warnings with severity/type/read filters, acknowledgement, and future delivery hooks (Push, Telegram, SMS).
8. **Analytics & Reports**: Daily, weekly, and monthly charts for soil moisture, water consumption, pump running hours, irrigation cycles, and animal intrusion frequency, with CSV and PDF export.
9. **Farm & Crop Management**: Full CRUD for farms and fields/zones with crop type, soil type, planting date, and moisture thresholds.
10. **Sensor & Device Management**: Device registry (`soil_moisture`, `pir`, `ir_laser`, `arduino_esp8266`, `pump_controller`), simulated online/offline toggling, and hardware API key generation/rotation.
11. **Settings**: Farmer profile, weather location, default irrigation thresholds, notification channel preferences, Demo Mode toggle, and password change.

---

## Folder Structure

```text
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── config/          # env.js, db.js
│   │   ├── controllers/     # REST route handlers
│   │   ├── middleware/      # JWT auth, device auth, error handling
│   │   ├── models/          # Mongoose schemas & indexes
│   │   ├── routes/          # Express routers
│   │   ├── seed/            # Sample farmer & 14-day historical seeder
│   │   ├── services/        # Irrigation, intrusion, weather, simulator, notifications
│   │   ├── utils/           # Validation & classification helpers
│   │   ├── app.js
│   │   └── server.js
│   └── tests/               # Supertest + Vitest integration tests
└── frontend/
    ├── .env.example
    ├── package.json
    ├── index.html
    ├── vite.config.js
    └── src/
        ├── api/             # Axios client & error helpers
        ├── components/      # Layout, ProtectedRoute, Modal, StatusBadge
        ├── context/         # AuthContext
        ├── pages/           # 12 application pages
        └── utils/           # CSV & PDF report exporters
```

---

## Prerequisites

- **Node.js** v18+ (tested on Node v24)
- **npm** v9+
- **MongoDB**: either a local MongoDB Community Server OR a free cloud **MongoDB Atlas** cluster.

---

## MongoDB Setup Options

### Option A: Local MongoDB
Install MongoDB Community Server and ensure it is running on `mongodb://127.0.0.1:27017`.

### Option B: MongoDB Atlas (Recommended if MongoDB is not installed locally)
1. Create a free account at https://www.mongodb.com/atlas and provision an **M0 Free Cluster**.
2. In **Database Access**, create a database user with username and password.
3. In **Network Access**, add your IP address (or `0.0.0.0/0` for development testing).
4. Click **Connect → Drivers** and copy your connection string:
   ```
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/smartfarm?retryWrites=true&w=majority
   ```
5. Paste that URI into `backend/.env` as `MONGODB_URI=...`.

### Option C: Local In-Memory Evaluation Mode (No MongoDB installation required)
For quick local testing without installing MongoDB, set `USE_IN_MEMORY_DB=true` in `backend/.env`. Note that in-memory data resets when the backend stops.

---

## Installation & Running Instructions

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` to set `MONGODB_URI`, `JWT_SECRET`, and optionally `OPENWEATHER_API_KEY`.

Seed sample data (optional — the server also auto-seeds a demo account if the database is empty):
```bash
npm run seed
```

Start the backend server:
```bash
npm run dev
```
The API runs at `http://localhost:5000` (health check: `GET /api/health`).

### 2. Frontend Setup
Open a second terminal:
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
The frontend runs at `http://localhost:5173`.

### 3. Demo Account Credentials
If seeded, you can sign in immediately with:
- **Email:** `demo@smartfarm.io`
- **Password:** `SmartFarm123!`

Or register a new farmer account and click **"Load Sample Farm & Sensors"** from the Dashboard or Farm Management page.

---

## Running Tests & Production Build

- **Run backend API integration tests:**
  ```bash
  cd backend
  npm test
  ```
- **Build frontend for production:**
  ```bash
  cd frontend
  npm run build
  ```

---

## Future ESP8266 / Arduino Hardware Integration

1. Register each microcontroller/sensor on the **Devices & Sensors** page and copy its generated `deviceApiKey`.
2. Send telemetry over HTTPS/HTTP with headers:
   - `x-device-id: <DEVICE_ID>`
   - `x-device-key: <DEVICE_API_KEY>`
3. Available hardware endpoints:
   - `POST /api/device/moisture` — Submit soil moisture reading (`{ "moisturePercentage": 42.3, "timestamp": "<ISO-8601>" }`)
   - `POST /api/device/intrusion` — Submit PIR / IR / Laser event (`{ "sensorType": "PIR", "activateAlarm": true, "timestamp": "<ISO-8601>" }`)
   - `POST /api/device/pump-status` — Report physical relay state (`{ "pumpStatus": "ON", "reason": "hardware_auto" }`)
   - `POST /api/device/heartbeat` — Update online status and fetch offline threshold configuration
   - `GET /api/device/commands` & `POST /api/device/commands/:commandId/ack` — Poll and acknowledge authorized pump/alarm commands
4. **Offline Safety**: Always mirror `minMoistureThreshold` and `maxMoistureThreshold` in the ESP8266/Arduino EEPROM/flash so automatic pump cutoff continues safely even if Wi-Fi/internet disconnects.

