# HealthSphere

HealthSphere is a college-project MVP for general health education. It accepts manual, fictional or anonymized entries and returns understandable, rule-based health context and wellness guidance.

## MVP scope

- Manual entry for BMI, sleep, weekly activity, and water intake
- Standalone BMI, hydration and sleep-schedule tools
- Guided breathing exercise and weekly educational challenge
- Myth vs fact cards, did-you-know facts, searchable glossary and mini courses
- Trusted public-health resources
- Basic browser and server validation
- Predefined wellness rules with clear explanations
- User registration and session-based authentication (bcrypt + SQLite-backed sessions)
- Not a diagnostic tool and not a substitute for a healthcare professional

## Requirements

- **Node.js** 22 or later
- **npm** 9 or later

Check your versions with:

```bash
node --version
npm --version
```

### Windows

This project depends on `better-sqlite3` and `bcrypt`, both of which include
native binaries compiled for Windows (`win32-x64` and `win32-arm64`).

**Most users do not need a C++ compiler.** When you run `npm install`, the
package manager downloads a prebuilt binary that matches your Node.js version
and architecture. No additional tooling is required as long as a compatible
prebuilt is available.

**If installation falls back to compiling from source** (for example, if you
are using an unusual Node.js build or a future version not yet covered by the
prebuilts), you will need:

- **Visual Studio 2022** (Community edition is free) with the
  **Desktop development with C++** workload, **or**
- The standalone **Build Tools for Visual Studio 2022** (smaller download)
  with the same workload selected during installation.

Install Build Tools: <https://visualstudio.microsoft.com/downloads/#build-tools-for-visual-studio-2022>

You can also install the prerequisite via the official Node.js Windows
installer — check **Automatically install the necessary tools** on the
_Tools for Native Modules_ step.

After installing the build tools, re-run `npm install` in the project directory.

## Local setup

**1. Install dependencies**

```bash
npm install
```

**2. Create your environment file**

```bash
cp .env.example .env
```

**3. Generate a secure SESSION_SECRET**

Open `.env` and replace the placeholder value with a long random string.
You can generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Paste the output as the value of `SESSION_SECRET` in `.env`. Never commit `.env` to version control.

**4. Start the server**

```bash
npm start
```

The server starts at [http://localhost:3000](http://localhost:3000).

**5. Database**

The `data/` directory and `data/healthsphere.db` SQLite database are created automatically on first start. You do not need to create them manually.

## API endpoints

### Authentication

| Method | Path                 | Description                             |
| ------ | -------------------- | --------------------------------------- |
| `POST` | `/api/auth/register` | Create a new patient account            |
| `POST` | `/api/auth/login`    | Sign in and receive a session cookie    |
| `GET`  | `/api/auth/me`       | Return the authenticated user's profile |
| `PATCH` | `/api/auth/profile` | Update the authenticated user's name only |
| `POST` | `/api/auth/logout`   | Destroy the current session             |

**Register** — `POST /api/auth/register`

```json
{
  "fullName": "Jane Smith",
  "identifier": "jane@example.com",
  "password": "YourPassword123",
  "confirmPassword": "YourPassword123",
  "role": "patient"
}
```

`identifier` accepts an email address or a mobile number (e.g. `+14155550100`).
Passwords must be between 8 characters and 72 bytes.

**Login** — `POST /api/auth/login`

```json
{
  "identifier": "jane@example.com",
  "password": "YourPassword123"
}
```

A session cookie (`connect.sid`) is set on success.

**Me** — `GET /api/auth/me`

No request body. Requires the session cookie from login. Returns the current user's public profile.

**Profile update** — `PATCH /api/auth/profile`

Requires the session cookie from login. Accepts `{"fullName":"Jane Smith"}` and returns the updated public profile. Email and mobile number are read-only through this endpoint; passwords are never returned.

**Logout** — `POST /api/auth/logout`

No request body. Destroys the server-side session.

### Health analysis (public — no login required)

| Method | Path                 | Description                                             |
| ------ | -------------------- | ------------------------------------------------------- |
| `POST` | `/api/health-analysis` | Return BMI and age-aware wellness context with sources |

```json
{
  "age": 28,
  "heightValue": 170,
  "heightUnit": "cm",
  "weightValue": 70,
  "weightUnit": "kg",
  "sleepHours": 7.5,
  "activityMinutes": 150,
  "waterGlasses": 8
}
```

Height units are `cm` or `in`; weight units are `kg` or `lb`. BMI categories are only applied from age 20. For ages 13–19, the response gives the BMI calculation without an adult category because CDC child and teen interpretation uses sex-specific BMI-for-age percentiles. Sleep and activity context varies by age; the check-in does not measure activity intensity, sleep quality, or hydration status. The endpoint is stateless and does not store health data.

### Stateless health tools

| Method | Path | Description |
| ------ | ---- | ----------- |
| `POST` | `/api/tools/bmi` | Calculate BMI and return age-appropriate adult or youth context |
| `POST` | `/api/tools/hydration` | Return a clearly limited weight-based hydration estimate |
| `POST` | `/api/tools/sleep-schedule` | Calculate a suggested bedtime from wake time and target duration |

### Vitals analysis and monitoring

| Method | Path | Description |
| ------ | ---- | ----------- |
| `POST` | `/api/vitals-analysis` | Validate one reading and return source-linked context and range status; never stores the reading |

Supported `type` values are `bloodPressure`, `bloodSugar`, `heartRate`, `spo2`, `temperature`, and `respiratoryRate`. Include an ISO `recordedAt` timestamp. Blood glucose requires `unit` (`mg/dL` or `mmol/L`) and a context (`fasting`, `beforeMeal`, `afterMeal`, or `random`). Heart rate and respiratory rate require `resting` or `afterActivity`. Temperature requires a unit (`°C` or `°F`), measurement site and activity context (`resting` or `afterActivity`). `age` is optional and is only used when a source requires age context.

HealthSphere keeps entered readings in browser page memory only. They are not written to the server or database, and are lost when the page is refreshed or closed. The weekly CSV is generated from readings still in the current page session. It reports the rolling seven-day window, keeps glucose contexts separate and does not calculate clinical averages. Weight history is not currently collected and is marked unavailable in the report.

Reference comparisons are educational and cannot diagnose a condition. For home glucose readings, HealthSphere does not apply laboratory diagnostic thresholds as personal targets. SpO2 uses the general 95–100% range and escalation guidance described by MedlinePlus, with caveats for personal targets, lung disease, elevation and device accuracy. Serious symptoms warrant urgent medical attention even if a number appears reassuring.

### Wellness check (public — no login required)

| Method | Path                  | Description                               |
| ------ | --------------------- | ----------------------------------------- |
| `POST` | `/api/wellness-check` | Submit wellness data and receive guidance |

```json
{
  "age": 28,
  "sleepHours": 7.5,
  "activityMinutes": 150,
  "waterGlasses": 8
}
```

Returns three age-aware wellness insights and a disclaimer. No data is stored.

## Notes

- Use only fictional or anonymized example data while testing.
- The session cookie is `HttpOnly` and `SameSite=Lax`. It is not `Secure` on localhost; `Secure` is enabled automatically when `NODE_ENV=production`.
- Passwords are hashed with bcrypt (cost factor 12) and never stored in plaintext.
