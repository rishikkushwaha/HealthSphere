# HealthSphere Testing Report

**Tester:** Ayush  
**Branch:** `testing-documentation`  
**Environment:** Windows, Node.js v22.19.0, Express `^5.1.0` (`http://127.0.0.1:3000`)

---

## 1. Testing Summary

* **Backend API tests (`POST /api/wellness-check` & `GET /api/wellness-check`):** Executed against a live local `server.js` instance. All 7 executed API test cases/sub-cases passed with expected HTTP status codes and JSON payloads.
* **Browser UI, Client Validation, Integration & Mobile Responsiveness tests:** **Not Run** — automated browser execution via Chrome DevTools could not connect (`DevToolsActivePort` not found; Chrome remote debugging is not enabled). Per project rules, these tests are recorded as **Not Run** rather than marked as passed.

---

## 2. Test Cases & Results

| Test ID | Category | Test Description | Input | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Valid health-data submission (API) | Submit valid values below recommended wellness thresholds | `POST /api/wellness-check` with `{ "age": 20, "sleepHours": 6, "activityMinutes": 120, "waterGlasses": 4 }` | HTTP `200`; 3 guidance insights (sleep < 7, activity < 150, water < 6) and disclaimer | HTTP `200`; returned 3 expected guidance insights and disclaimer | **Passed** |
| **TC-02** | Valid health-data submission (API) | Submit valid boundary and threshold-meeting values (lower & upper bounds) | Lower/threshold: `{ "age": 13, "sleepHours": 7, "activityMinutes": 150, "waterGlasses": 6 }` <br>Upper: `{ "age": 120, "sleepHours": 24, "activityMinutes": 10080, "waterGlasses": 30 }` | HTTP `200`; 3 positive guidance insights and disclaimer for both | HTTP `200` for both payloads; returned 3 positive guidance insights and disclaimer | **Passed** |
| **TC-03** | Empty form submission (Browser) | Submit the form in the browser with all fields empty | All 4 form inputs left blank | Browser HTML5 `required` validation blocks submission; `#result` stays hidden | Not executed (Chrome remote debugging unavailable) | **Not Run** |
| **TC-04a** | Missing fields (API) | Omit required fields in API request | `POST /api/wellness-check` with `{ "age": 25, "sleepHours": 7 }` | HTTP `400` with `{ "error": "Please enter realistic values for every field." }` | HTTP `400` with `{ "error": "Please enter realistic values for every field." }` | **Passed** |
| **TC-04b** | Missing fields (Browser) | Submit browser form with only `age` filled | `age: 25`, remaining 3 fields blank | Browser HTML5 `required` validation blocks submission | Not executed (Chrome remote debugging unavailable) | **Not Run** |
| **TC-05** | Negative values (API) | Submit negative numbers for all fields | `POST /api/wellness-check` with `{ "age": -5, "sleepHours": -1, "activityMinutes": -10, "waterGlasses": -2 }` | HTTP `400` with `{ "error": "Please enter realistic values for every field." }` | HTTP `400` with `{ "error": "Please enter realistic values for every field." }` | **Passed** |
| **TC-06a** | Unrealistic values (API) | Submit `age` below minimum (`10`) and values above maximums (`150`, `25`, `10081`, `35`) | `{ "age": 10, "sleepHours": 7, "activityMinutes": 150, "waterGlasses": 6 }` and `{ "age": 150, "sleepHours": 25, "activityMinutes": 10081, "waterGlasses": 35 }` | HTTP `400` with `{ "error": "Please enter realistic values for every field." }` | HTTP `400` with `{ "error": "Please enter realistic values for every field." }` for both | **Passed** |
| **TC-06b** | Unrealistic values (Browser) | Enter out-of-range values in browser form | `age: 10`, `sleepHours: 25`, `activityMinutes: 10081`, `waterGlasses: 35` | Browser HTML5 `min`/`max` validation blocks submission | Not executed (Chrome remote debugging unavailable) | **Not Run** |
| **TC-07** | Invalid API requests | Test unsupported HTTP method, non-numeric string, and malformed JSON | `GET /api/wellness-check`; `POST` with `{ "age": "abc", "sleepHours": 7, "activityMinutes": 100, "waterGlasses": 5 }`; `POST` with `{bad json` | `GET` returns `404`; non-numeric `age` returns `400` JSON error; malformed JSON returns `400` | `GET` returned `404`; non-numeric `age` returned `400` with `{ "error": "Please enter realistic values for every field." }`; malformed JSON returned `400` (`SyntaxError`) | **Passed** |
| **TC-08** | Server connection failures | Submit browser form while `server.js` is stopped | Valid form inputs with backend server offline | `fetch` rejects; `app.js` catches error, clears `#insight-list`, displays error in `#disclaimer`, and shows `#result` | Not executed (Chrome remote debugging unavailable) | **Not Run** |
| **TC-09** | Frontend & backend integration | Submit valid form in live browser and verify DOM updates from API response | `age: 20`, `sleepHours: 6`, `activityMinutes: 120`, `waterGlasses: 4` in browser | `#result` becomes visible; `#insight-list` renders 3 `<li>` items; `#disclaimer` displays medical disclaimer | Not executed (Chrome remote debugging unavailable) | **Not Run** |
| **TC-10** | Mobile responsiveness | Verify layout at desktop (`1280x800`) and mobile (`375x667`) viewports | Inspect `public/index.html` + `public/style.css` at `1280px` and `375px` | `.field-grid` uses 2 columns on desktop and 1 column at `<= 640px` without horizontal overflow | Not executed (Chrome remote debugging unavailable) | **Not Run** |

---

## 3. Observations from Code Inspection & API Testing

* **No automated test file exists yet:** `package.json` defines `"test": "node --test"`, but no `*.test.js` files are currently present in the repository.
* **Empty string coercion note (API):** In `server.js`, `toNumber("")` evaluates to `0`, which falls within `0..24` (`sleepHours`), `0..10080` (`activityMinutes`), and `0..30` (`waterGlasses`), though `age: ""` fails `13..120`. In the browser, HTML5 `required` attributes prevent empty fields from being submitted through the UI.
* **How to complete the remaining browser tests:** Start the app with `npm start` (or `npm run dev`), open `http://localhost:3000` in a browser (or enable Chrome remote debugging at `chrome://inspect/#remote-debugging`), and execute `TC-03`, `TC-04b`, `TC-06b`, `TC-08`, `TC-09`, and `TC-10`.
