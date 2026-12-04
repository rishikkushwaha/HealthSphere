# HealthSphere

HealthSphere is a college-project MVP for general wellness education. It accepts manual, fictional or anonymized entries and returns understandable, rule-based wellness guidance.

## MVP scope

- Manual entry for sleep, weekly activity, and water intake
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

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/register` | Create a new patient account |
| `POST` | `/api/auth/login` | Sign in and receive a session cookie |
| `GET` | `/api/auth/me` | Return the authenticated user's profile |
| `POST` | `/api/auth/logout` | Destroy the current session |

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

**Logout** — `POST /api/auth/logout`

No request body. Destroys the server-side session.

### Wellness check (public — no login required)

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/wellness-check` | Submit wellness data and receive guidance |

```json
{
  "age": 28,
  "sleepHours": 7.5,
  "activityMinutes": 150,
  "waterGlasses": 8
}
```

Returns a list of wellness insights and a disclaimer. No data is stored.

## Notes

- Use only fictional or anonymized example data while testing.
- The session cookie is `HttpOnly` and `SameSite=Lax`. It is not `Secure` on localhost; `Secure` is enabled automatically when `NODE_ENV=production`.
- Passwords are hashed with bcrypt (cost factor 12) and never stored in plaintext.
