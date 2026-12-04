# HealthSphere Documentation

## 1. Project Overview

**HealthSphere** is a lightweight, beginner-friendly Personal Health Analysis and Wellness Platform MVP built for general wellness education. It allows users to manually enter four everyday wellness metrics—age, average nightly sleep, weekly physical activity, and daily water intake—using fictional or anonymized data, and returns clear, rule-based wellness guidance alongside an explicit medical disclaimer.

HealthSphere does not store user data, require accounts, or provide medical diagnoses.

---

## 2. Problem Statement

Many health and wellness applications are overly complex, require account registration, collect sensitive personal data, or present opaque recommendations. Students and everyday users who simply want quick, understandable feedback on basic lifestyle habits (sleep, activity, and hydration) need a transparent, privacy-preserving educational tool that demonstrates how client–server validation and rule-based guidance work without storing personal health information.

---

## 3. Objectives

* Provide a clean, accessible web interface for manual entry of four core wellness metrics.
* Enforce realistic input boundaries on both the client (HTML5 form constraints) and server (Express validation helpers).
* Generate straightforward, rule-based educational insights for sleep, weekly activity, and hydration.
* Communicate clearly that the platform is for general wellness education only and is not a diagnostic or medical tool.
* Keep the architecture minimal, readable, and easy to run locally without external databases or third-party APIs.

---

## 4. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Runtime** | Node.js | Executes the backend server |
| **Backend Framework** | Express (`^5.1.0`) | Serves static frontend files and handles `POST /api/wellness-check` |
| **Frontend Markup** | HTML5 (`public/index.html`) | Semantic form structure, built-in input constraints, and `aria-live` result region |
| **Frontend Styling** | CSS3 (`public/style.css`) | Responsive grid layout, card styling, and mobile breakpoint (`<= 640px`) |
| **Frontend Logic** | Vanilla JavaScript (`public/app.js`) | Intercepts form submission, calls the API via `fetch`, and updates the DOM |
| **Test Runner** | `node --test` (configured in `package.json`) | Built-in Node.js test runner script (`npm test`) |

---

## 5. System Architecture

HealthSphere follows a simple **client–server** architecture:

```text
+-----------------------------------+       HTTP GET / (static files)        +-----------------------------------+
|         Browser (Client)          | <------------------------------------- |     Express Server (server.js)    |
|                                   |                                        |                                   |
|  - public/index.html (Form & UI)  |   POST /api/wellness-check (JSON)      |  - express.static("public")       |
|  - public/style.css (Layout)      | -------------------------------------> |  - express.json()                 |
|  - public/app.js (fetch & DOM)    | <------------------------------------- |  - Input validation (isBetween)   |
|                                   |   200 OK { insights, disclaimer }      |  - Rule-based insight generation  |
+-----------------------------------+   or 400 Bad Request { error }         +-----------------------------------+
```

1. **Static Serving:** Express serves `public/index.html`, `public/style.css`, and `public/app.js` from the `public/` directory.
2. **Client Submission:** When the user submits `#wellness-form`, `app.js` prevents default page reload, reads form entries via `FormData`, and sends a `POST` request with a JSON body to `/api/wellness-check`.
3. **Server Validation & Rules:** `server.js` parses the numeric fields, checks each against its allowed range, and either returns HTTP `400` with an error message or evaluates predefined wellness thresholds and returns HTTP `200` with `insights` and `disclaimer`.
4. **UI Rendering:** `app.js` renders the returned `insights` list and `disclaimer` inside `#result` (or displays the caught error message if the request fails).

---

## 6. Module Descriptions

* **`server.js`**
  * Initializes Express on `process.env.PORT || 3000`, configures `express.json()` and `express.static(path.join(__dirname, "public"))`.
  * Defines `toNumber(value)` and `isBetween(value, minimum, maximum)` helpers.
  * Implements `POST /api/wellness-check`, validating:
    * `age`: `13` to `120`
    * `sleepHours`: `0` to `24`
    * `activityMinutes`: `0` to `10080`
    * `waterGlasses`: `0` to `30`
  * Evaluates three rule-based thresholds (`sleepHours < 7`, `activityMinutes < 150`, `waterGlasses < 6`) and returns `insights` + `disclaimer`.
* **`public/index.html`**
  * Defines the page header, privacy/non-diagnostic notice, `#wellness-form` with `type="number"`, `required`, `min`, `max`, and `step` attributes, and the `#result` section (`aria-live="polite"`, initially `hidden`).
* **`public/app.js`**
  * Attaches a `submit` listener to `#wellness-form`, sends `POST /api/wellness-check`, parses JSON, populates `#insight-list` and `#disclaimer`, and handles network or server errors in a `try/catch` block.
* **`public/style.css`**
  * Provides responsive container sizing (`.page-shell`), card layout (`.card`), a two-column `.field-grid`, focus states, and a mobile media query (`@media (max-width: 640px)`) that switches `.field-grid` to a single column.
* **`package.json`**
  * Defines package metadata, `start` (`node server.js`), `dev` (`node --watch server.js`), and `test` (`node --test`) scripts, and lists `express` (`^5.1.0`) as the sole dependency.

---

## 7. Testing Report

Detailed test cases, inputs, expected results, actual observed outputs, and current statuses are documented in [TESTING.md](TESTING.md).

* **Executed & Passed:** Backend API validation and rule-evaluation tests (`TC-01`, `TC-02`, `TC-04a`, `TC-05`, `TC-06a`, `TC-07`).
* **Not Yet Executed:** Browser-based UI, HTML5 form validation, server-offline error handling, and mobile responsiveness tests (`TC-03`, `TC-04b`, `TC-06b`, `TC-08`, `TC-09`, `TC-10`), which require an interactive browser or Chrome remote debugging session.

---

## 8. Current Limitations

* **No Data Persistence:** Entries are processed in memory per request and discarded immediately; there is no database or history view.
* **No User Authentication:** All interactions are anonymous with no user accounts or profiles.
* **Fixed Rule Thresholds:** Guidance is based on static thresholds (`7` hours sleep, `150` weekly activity minutes, `6` glasses of water) and does not adapt to age or individual health conditions.
* **No Automated Test Suite Files:** Although `npm test` (`node --test`) is configured in `package.json`, no automated test scripts are included in the repository yet.
* **No Medical/Diagnostic Capability:** Intended strictly for general wellness education using fictional or anonymized data.

---

## 9. Future Scope

* Add automated unit and integration tests using `node --test` so API checks can run in CI with `npm test`.
* Add optional local storage or opt-in database persistence for tracking wellness trends over time.
* Expand wellness metrics (e.g., stress level, screen-time breaks, or sleep consistency) while keeping privacy notices clear.
* Refine age-aware guidance ranges and accessibility enhancements.
