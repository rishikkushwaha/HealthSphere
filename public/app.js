const authView = document.querySelector("#auth-view");
const dashboardApp = document.querySelector("#dashboard-app");
const dashboardSidebar = document.querySelector("#dashboard-sidebar");
const dashboardMain = document.querySelector(".dashboard-main");
const dashboardNavLinks = document.querySelectorAll("[data-dashboard-view]");
const dashboardPanels = document.querySelectorAll("[data-dashboard-panel]");
const dashboardViewActions = document.querySelectorAll("[data-open-dashboard-view]");
const profileNavLink = document.querySelector('[data-dashboard-view="profile"]');
const loginView = document.querySelector("#login-view");
const registerView = document.querySelector("#register-view");
const openRegisterLink = document.querySelector("#open-register-link");
const backToLoginLink = document.querySelector("#back-to-login-link");

const sessionBadge = document.querySelector("#session-badge");
const userGreeting = document.querySelector("#user-greeting");
const backToTopLink = document.querySelector("#back-to-top-link");
const logoutBtn = document.querySelector("#logout-btn");

const loginForm = document.querySelector("#login-form");
const loginIdentifierInput = document.querySelector("#login-identifier");
const loginPasswordInput = document.querySelector("#login-password");
const loginFeedback = document.querySelector("#login-feedback");
const loginBtn = document.querySelector("#login-btn");
const forgotBtn = document.querySelector("#forgot-btn");

const registerForm = document.querySelector("#register-form");
const registerNameInput = document.querySelector("#register-name");
const registerIdentifierInput = document.querySelector("#register-identifier");
const registerPasswordInput = document.querySelector("#register-password");
const registerConfirmInput = document.querySelector("#register-confirm");
const registerFeedback = document.querySelector("#register-feedback");
const registerBtn = document.querySelector("#register-btn");
const profileForm = document.querySelector("#profile-form");
const profileNameInput = document.querySelector("#profile-full-name");
const profileEmail = document.querySelector("#profile-email");
const profileMobile = document.querySelector("#profile-mobile");
const profileFeedback = document.querySelector("#profile-feedback");
const profileCancelBtn = document.querySelector("#profile-cancel");
const profileSaveBtn = document.querySelector("#profile-save");

const wellnessForm = document.querySelector("#wellness-form");
const wellnessSubmitBtn = document.querySelector("#wellness-submit-btn");
const sampleBtn = document.querySelector("#sample-btn");
const resultSection = document.querySelector("#result");
const resultStatus = document.querySelector("#result-status");
const analysisResults = document.querySelector("#analysis-results");
const disclaimer = document.querySelector("#disclaimer");

const sleepInput = document.querySelector("#sleepHours");
const activityInput = document.querySelector("#activityMinutes");
const waterInput = document.querySelector("#waterGlasses");
const metricSleep = document.querySelector("#metric-sleep");
const metricActivity = document.querySelector("#metric-activity");
const metricWater = document.querySelector("#metric-water");

const MVP_ROLE = "patient";
let currentUser = null;

function showFeedback(element, message, type = "error") {
  element.textContent = message;
  element.className = `form-feedback is-${type}`;
  element.hidden = false;
}

function clearFeedback(element) {
  element.hidden = true;
  element.textContent = "";
}

function extractUser(data) {
  if (!data || typeof data !== "object") return null;

  const candidate =
    data.user && typeof data.user === "object" ? data.user : data;

  if (
    candidate &&
    (candidate.id || candidate.name || candidate.email || candidate.mobile)
  ) {
    return {
      id: candidate.id,
      name: candidate.name || "",
      email: candidate.email || "",
      mobile: candidate.mobile || "",
    };
  }

  return null;
}

function setAuthenticatedUser(user) {
  currentUser = user;
  updateAuthenticatedIdentity(user);
  renderProfile(user);
  profileNavLink.hidden = false;
  authView.hidden = true;
  dashboardApp.hidden = false;
  dashboardApp.classList.remove("is-guest");
  dashboardSidebar.hidden = false;
  showDashboardView("dashboard");
}

function updateAuthenticatedIdentity(user) {
  const displayName = user.name || user.email || user.mobile || "Patient";
  const contact = user.email || user.mobile;
  const contactSuffix =
    contact && contact !== displayName ? ` (${contact})` : "";

  sessionBadge.textContent = "Signed In";
  sessionBadge.classList.add("is-authenticated");
  userGreeting.textContent = `Signed in as ${displayName}${contactSuffix}`;
  userGreeting.hidden = false;
  logoutBtn.hidden = false;
  backToTopLink.hidden = true;
}

function renderProfile(user) {
  profileNameInput.value = user.name || "";
  profileEmail.textContent = user.email || "Not registered";
  profileMobile.textContent = user.mobile || "Not registered";
}

function setGuestState() {
  currentUser = null;
  profileNavLink.hidden = true;
  profileForm.reset();
  profileEmail.textContent = "Not registered";
  profileMobile.textContent = "Not registered";
  clearFeedback(profileFeedback);
  sessionBadge.textContent = "Guest Access";
  sessionBadge.classList.remove("is-authenticated");
  userGreeting.textContent = "";
  userGreeting.hidden = true;
  logoutBtn.hidden = true;
  backToTopLink.hidden = false;
  authView.hidden = false;
  dashboardApp.hidden = false;
  dashboardApp.classList.add("is-guest");
  dashboardSidebar.hidden = false;
  showDashboardView("wellness");
}

function showDashboardView(viewName) {
  if (viewName === "profile" && !currentUser) viewName = "wellness";

  dashboardPanels.forEach((panel) => {
    panel.hidden = panel.dataset.dashboardPanel !== viewName;
  });

  dashboardNavLinks.forEach((link) => {
    const isActive = link.dataset.dashboardView === viewName;
    link.classList.toggle("is-active", isActive);

    if (isActive) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });
}

dashboardNavLinks.forEach((link) => {
  link.addEventListener("click", () => {
    showDashboardView(link.dataset.dashboardView);
    dashboardMain.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

dashboardViewActions.forEach((button) => {
  button.addEventListener("click", () => {
    showDashboardView(button.dataset.openDashboardView);
    dashboardMain.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

document.querySelectorAll(".toggle-password").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.target);
    if (!input) return;

    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";

    button.setAttribute(
      "aria-label",
      isHidden ? "Hide password" : "Show password",
    );
    button.setAttribute("aria-pressed", String(isHidden));

    const eyeOpen = button.querySelector(".eye-open");
    const eyeClosed = button.querySelector(".eye-closed");

    if (eyeOpen && eyeClosed) {
      eyeOpen.hidden = isHidden;
      eyeClosed.hidden = !isHidden;
    }
  });
});

openRegisterLink.addEventListener("click", (event) => {
  event.preventDefault();
  clearFeedback(loginFeedback);
  loginView.hidden = true;
  registerView.hidden = false;
  registerNameInput.focus();
});

backToLoginLink.addEventListener("click", (event) => {
  event.preventDefault();
  clearFeedback(registerFeedback);
  registerView.hidden = true;
  loginView.hidden = false;
  loginIdentifierInput.focus();
});

forgotBtn.addEventListener("click", () => {
  showFeedback(
    loginFeedback,
    "Password recovery is not available yet. Please contact the project team if you need help accessing your account. You can also use the Weekly Wellness Check without signing in.",
    "info",
  );
});

async function postAuthEndpoint(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    const error = new Error(
      `Backend endpoint ${url} is not connected yet. You can still use the Weekly Wellness Check dashboard below.`,
    );

    error.notConnected = true;
    throw error;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error || "Request failed. Please check your details and try again.",
    );
  }

  return data;
}

async function restoreSession() {
  try {
    const response = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
    });

    const contentType = response.headers.get("content-type") || "";

    if (!response.ok || !contentType.includes("application/json")) {
      setGuestState();
      return false;
    }

    const data = await response.json();
    const user = extractUser(data);

    if (user) {
      setAuthenticatedUser(user);
      return true;
    }
  } catch {
    // Keep guest access available if session check fails.
  }

  setGuestState();
  return false;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFeedback(loginFeedback);

  const identifier = loginIdentifierInput.value.trim();
  const password = loginPasswordInput.value;

  if (!identifier) {
    showFeedback(loginFeedback, "Please enter your email or mobile number.");
    loginIdentifierInput.focus();
    return;
  }

  if (!password) {
    showFeedback(loginFeedback, "Please enter your password.");
    loginPasswordInput.focus();
    return;
  }

  loginBtn.disabled = true;

  try {
    const data = await postAuthEndpoint("/api/auth/login", {
      role: MVP_ROLE,
      identifier,
      password,
      remember: document.querySelector("#remember-me").checked,
    });

    const user = extractUser(data);

    if (user) {
      setAuthenticatedUser(user);
    } else {
      const hasSession = await restoreSession();

      if (!hasSession) {
        throw new Error(
          "Login succeeded, but the session could not be verified. Please try again.",
        );
      }
    }

    loginPasswordInput.value = "";

    showFeedback(
      loginFeedback,
      data.message || "Signed in successfully.",
      "success",
    );

    dashboardApp.scrollIntoView({ behavior: "smooth" });
  } catch (error) {
    showFeedback(
      loginFeedback,
      error.message,
      error.notConnected ? "info" : "error",
    );
  } finally {
    loginBtn.disabled = false;
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFeedback(registerFeedback);

  const fullName = registerNameInput.value.trim();
  const identifier = registerIdentifierInput.value.trim();
  const password = registerPasswordInput.value;
  const confirmPassword = registerConfirmInput.value;

  if (!fullName) {
    showFeedback(registerFeedback, "Please enter your full name.");
    registerNameInput.focus();
    return;
  }

  if (!identifier) {
    showFeedback(
      registerFeedback,
      "Please enter your email or mobile number.",
    );
    registerIdentifierInput.focus();
    return;
  }

  if (password.length < 8) {
    showFeedback(
      registerFeedback,
      "Password must be at least 8 characters.",
    );
    registerPasswordInput.focus();
    return;
  }

  if (password !== confirmPassword) {
    showFeedback(registerFeedback, "Passwords do not match.");
    registerConfirmInput.focus();
    return;
  }

  registerBtn.disabled = true;

  try {
    const data = await postAuthEndpoint("/api/auth/register", {
      role: MVP_ROLE,
      fullName,
      identifier,
      password,
      confirmPassword,
    });

    const hasSession = await restoreSession();

    if (!hasSession) {
      showFeedback(
        registerFeedback,
        data.message || "Account created! You can now log in.",
        "success",
      );
    }
  } catch (error) {
    showFeedback(
      registerFeedback,
      error.message,
      error.notConnected ? "info" : "error",
    );
  } finally {
    registerBtn.disabled = false;
  }
});

logoutBtn.addEventListener("click", async () => {
  logoutBtn.disabled = true;

  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Reset client UI state even if network request fails.
  } finally {
    logoutBtn.disabled = false;
    setGuestState();
    loginPasswordInput.value = "";
    clearFeedback(loginFeedback);
    clearFeedback(registerFeedback);
  }
});

profileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFeedback(profileFeedback);
  if (!profileForm.reportValidity()) return;

  const fullName = profileNameInput.value.trim();
  if (!fullName) {
    showFeedback(profileFeedback, "Please enter your full name.");
    profileNameInput.focus();
    return;
  }

  profileSaveBtn.disabled = true;
  try {
    const response = await fetch("/api/auth/profile", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName }),
    });
    const data = await response.json();
    if (response.status === 401) {
      setGuestState();
      showFeedback(loginFeedback, "Your session expired. Please sign in again.");
      return;
    }
    if (!response.ok) {
      throw new Error(data.error || "Profile update failed. Please try again.");
    }

    const updatedUser = extractUser(data);
    if (!updatedUser) throw new Error("The updated profile could not be loaded.");
    currentUser = updatedUser;
    renderProfile(updatedUser);
    updateAuthenticatedIdentity(updatedUser);
    showFeedback(profileFeedback, data.message || "Profile updated successfully.", "success");
  } catch (error) {
    const message = error instanceof TypeError
      ? "Cannot connect to HealthSphere. Check your connection and try again."
      : error.message || "Profile update failed. Please try again.";
    showFeedback(profileFeedback, message);
  } finally {
    profileSaveBtn.disabled = false;
  }
});

profileCancelBtn.addEventListener("click", () => {
  if (currentUser) renderProfile(currentUser);
  clearFeedback(profileFeedback);
});

restoreSession();

function updateMetricPreview() {
  metricSleep.textContent =
    sleepInput.value !== ""
      ? `${sleepInput.value} hrs/night`
      : "— hrs/night";

  metricActivity.textContent =
    activityInput.value !== ""
      ? `${activityInput.value} min/wk`
      : "— min/wk";

  metricWater.textContent =
    waterInput.value !== ""
      ? `${waterInput.value} glasses/day`
      : "— glasses/day";
}

[sleepInput, activityInput, waterInput].forEach((input) => {
  input.addEventListener("input", updateMetricPreview);
});

function createAnalysisResultCard(result) {
  const card = document.createElement("article");
  card.className = "analysis-result-card";

  const heading = document.createElement("h4");
  heading.textContent = result.title;
  card.append(heading);

  const value = document.createElement("p");
  value.className = "analysis-result-value";
  value.textContent = result.value;
  card.append(value);

  const interpretation = document.createElement("p");
  interpretation.className = "analysis-result-interpretation";
  interpretation.textContent = result.interpretation;
  card.append(interpretation);

  [
    ["Reference", result.referenceRange],
    ["What this means", result.explanation],
    ["Why it matters", result.whyItMatters],
    ["Limitations", result.limitation],
    ["General next step", result.nextStep],
  ].forEach(([label, text]) => {
    const detail = document.createElement("p");
    const detailLabel = document.createElement("strong");
    detailLabel.textContent = `${label}: `;
    detail.append(detailLabel, document.createTextNode(text));
    card.append(detail);
  });

  if (
    result.source &&
    typeof result.source.name === "string" &&
    typeof result.source.url === "string" &&
    result.source.url.startsWith("https://")
  ) {
    const source = document.createElement("a");
    source.className = "analysis-source-link";
    source.href = result.source.url;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    source.textContent = `Source: ${result.source.name}`;
    card.append(source);
  }

  return card;
}

sampleBtn.addEventListener("click", () => {
  document.querySelector("#age").value = "24";
  document.querySelector("#heightValue").value = "170";
  document.querySelector("#heightUnit").value = "cm";
  document.querySelector("#weightValue").value = "70";
  document.querySelector("#weightUnit").value = "kg";
  sleepInput.value = "7.5";
  activityInput.value = "150";
  waterInput.value = "8";

  updateMetricPreview();
});

wellnessForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!wellnessForm.reportValidity()) return;

  const formData = new FormData(wellnessForm);
  const values = Object.fromEntries(formData.entries());

  wellnessSubmitBtn.disabled = true;

  try {
    ["age", "heightValue", "weightValue", "sleepHours", "activityMinutes", "waterGlasses"].forEach((name) => {
      const input = wellnessForm.elements.namedItem(name);
      if (input instanceof HTMLInputElement && input.type === "number") {
        if (!Number.isFinite(input.valueAsNumber)) {
          throw new Error(`Enter a valid number for ${name}.`);
        }
        values[name] = input.valueAsNumber;
      }
    });

    const response = await fetch("/api/health-analysis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Something went wrong. Please try again.",
      );
    }

    if (!Array.isArray(data.results) || data.results.length === 0) {
      throw new Error("The health analysis returned no results. Please try again.");
    }

    resultSection.classList.remove("is-error");
    resultStatus.textContent = "General information";
    analysisResults.replaceChildren(
      ...data.results.map(createAnalysisResultCard),
    );

    disclaimer.textContent = data.disclaimer;
    const snapshotDescription = document.querySelector("#snapshot-description");
    if (snapshotDescription) {
      snapshotDescription.textContent = `Latest temporary check-in: ${data.results.map((result) => `${result.title} ${result.value}`).join("; ")}. These entries are not saved.`;
    }
    resultSection.hidden = false;
  } catch (error) {
    resultSection.classList.add("is-error");
    resultStatus.textContent = "Validation Error";
    analysisResults.replaceChildren();
    disclaimer.textContent = error.message;
    resultSection.hidden = false;
  } finally {
    wellnessSubmitBtn.disabled = false;
  }
});

async function postToolEndpoint(url, payload) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Cannot reach the HealthSphere server. Make sure it is running, then try again.");
    }
    throw error;
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The tool could not complete the calculation.");
  return data;
}

function renderToolResult(container, data) {
  container.replaceChildren();
  const entries = Object.entries(data).filter(([key, value]) =>
    !["source", "tips", "result"].includes(key) &&
    typeof value !== "object"
  );
  entries.forEach(([key, value]) => {
    const row = document.createElement("p");
    const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
    row.innerHTML = `<strong>${label}: </strong>${String(value)}`;
    container.append(row);
  });
}

document.querySelector("#bmi-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const container = document.querySelector("#bmi-result");
  try {
    const data = await postToolEndpoint("/api/tools/bmi", {
      age: document.querySelector("#bmi-age").valueAsNumber,
      heightValue: document.querySelector("#bmi-height").valueAsNumber,
      heightUnit: document.querySelector("#bmi-height-unit").value,
      weightValue: document.querySelector("#bmi-weight").valueAsNumber,
      weightUnit: document.querySelector("#bmi-weight-unit").value,
    });
    container.replaceChildren(createAnalysisResultCard(data.result));
  } catch (error) {
    container.textContent = error.message;
  }
});

document.querySelector("#water-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const container = document.querySelector("#water-result");
  try {
    const data = await postToolEndpoint("/api/tools/hydration", {
      weightValue: document.querySelector("#water-weight").value,
      weightUnit: document.querySelector("#water-weight-unit").value,
    });
    container.innerHTML = `
      <p><strong>General estimate:</strong> ${data.estimatedLitres} litres (${data.estimatedMillilitres} mL) per day</p>
      <p><strong>Method:</strong> ${data.method}</p>
      <p><strong>Limitations:</strong> ${data.explanation} ${data.limitation}</p>
      <a class="analysis-source-link" href="${data.source.url}" target="_blank" rel="noopener noreferrer">Source: ${data.source.name}</a>
    `;
  } catch (error) {
    container.textContent = error.message;
  }
});

document.querySelector("#sleep-planner-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const container = document.querySelector("#sleep-planner-result");
  try {
    const data = await postToolEndpoint("/api/tools/sleep-schedule", {
      wakeTime: document.querySelector("#wake-time").value,
      targetDuration: document.querySelector("#sleep-duration").value,
    });
    container.innerHTML = `
      <p><strong>Suggested bedtime:</strong> ${data.bedtime}</p>
      <p><strong>Wake time:</strong> ${data.wakeTime}</p>
      <p><strong>Target sleep:</strong> ${data.targetDuration} hours</p>
      <p>${data.message}</p>
      <ul>${data.tips.map((tip) => `<li>${tip}</li>`).join("")}</ul>
      <a class="analysis-source-link" href="${data.source.url}" target="_blank" rel="noopener noreferrer">Source: ${data.source.name}</a>
    `;
  } catch (error) {
    container.textContent = error.message;
  }
});

const breathingOrb = document.querySelector("#breathing-orb");
const breathingPhase = document.querySelector("#breathing-phase");
const breathingCount = document.querySelector("#breathing-count");
let breathingTimer = null;
let breathingRunning = false;
let breathingElapsed = 0;
const breathingCycle = [
  { name: "Inhale", seconds: 4, className: "is-inhale" },
  { name: "Hold", seconds: 2, className: "is-hold" },
  { name: "Exhale", seconds: 6, className: "is-exhale" },
];

function updateBreathing() {
  let elapsedInCycle = breathingElapsed % 12;
  let phase = breathingCycle[0];
  if (elapsedInCycle >= 4 && elapsedInCycle < 6) phase = breathingCycle[1];
  if (elapsedInCycle >= 6) phase = breathingCycle[2];
  const phaseStart = elapsedInCycle < 4 ? 0 : elapsedInCycle < 6 ? 4 : 6;
  const remaining = phase.seconds - (elapsedInCycle - phaseStart);
  breathingPhase.textContent = phase.name;
  breathingCount.textContent = String(Math.max(1, remaining));
  breathingOrb.className = `breathing-orb ${phase.className}`;
  breathingElapsed += 1;
}

document.querySelector("#breathing-start").addEventListener("click", () => {
  if (breathingRunning) return;
  breathingRunning = true;
  if (breathingElapsed === 0) updateBreathing();
  breathingTimer = window.setInterval(updateBreathing, 1000);
});

document.querySelector("#breathing-pause").addEventListener("click", () => {
  breathingRunning = false;
  window.clearInterval(breathingTimer);
  breathingTimer = null;
  breathingPhase.textContent = "Paused";
  breathingOrb.className = "breathing-orb";
});

document.querySelector("#breathing-reset").addEventListener("click", () => {
  breathingRunning = false;
  window.clearInterval(breathingTimer);
  breathingTimer = null;
  breathingElapsed = 0;
  breathingPhase.textContent = "Ready";
  breathingCount.textContent = "0";
  breathingOrb.className = "breathing-orb";
});

const mythFacts = [
  { statement: "Drinking eight glasses of water every day is necessary for everyone.", fact: false, explanation: "Fluid needs vary with body size, activity, climate, diet and health circumstances.", source: "CDC - Water and Healthier Drinks", url: "https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html" },
  { statement: "A regular sleep schedule can help support a consistent sleep routine.", fact: true, explanation: "Keeping similar sleep and wake times is a practical sleep-hygiene step.", source: "CDC - About Sleep", url: "https://www.cdc.gov/sleep/about/index.html" },
  { statement: "BMI alone diagnoses obesity or another medical condition.", fact: false, explanation: "BMI is a screening measure and does not measure fat, muscle or overall health on its own.", source: "CDC - Adult BMI", url: "https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html" },
];

const facts = [
  { title: "Sleep supports focus", category: "Sleep", text: "A consistent sleep routine can support attention, mood and daytime energy.", source: "CDC - About Sleep", url: "https://www.cdc.gov/sleep/about/index.html" },
  { title: "Movement can be gradual", category: "Physical activity", text: "Activity guidance can include everyday movement such as walking or taking stairs.", source: "WHO - Physical Activity", url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity" },
  { title: "Food contributes to hydration", category: "Hydration", text: "Daily fluid intake comes from drinks and water contained in foods.", source: "CDC - Water and Healthier Drinks", url: "https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html" },
];

const glossaryTerms = [
  { term: "BMI", category: "Measurement", definition: "A screening value calculated from weight and height.", why: "It helps describe weight in relation to height, but not health on its own.", example: "BMI = weight in kilograms divided by height in metres squared.", source: "CDC", url: "https://www.cdc.gov/bmi/" },
  { term: "Hydration", category: "Nutrition", definition: "Maintaining adequate fluid balance in the body.", why: "Fluid needs vary across people and circumstances.", example: "Drinks and water in food both contribute.", source: "CDC", url: "https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html" },
  { term: "Sleep Cycle", category: "Sleep", definition: "Repeating stages of sleep through the night.", why: "Sleep structure and duration affect rest and recovery.", example: "A consistent bedtime can support a regular routine.", source: "CDC", url: "https://www.cdc.gov/sleep/about/index.html" },
  { term: "Physical Activity", category: "Movement", definition: "Body movement that uses energy.", why: "Regular movement supports physical and mental wellbeing.", example: "Walking, cycling and swimming are examples.", source: "WHO", url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity" },
  { term: "Reference Range", category: "Interpretation", definition: "A value range used as a general comparison.", why: "It may vary by age, measurement method and individual context.", example: "Adult BMI categories differ from youth BMI interpretation.", source: "CDC", url: "https://www.cdc.gov/bmi/" },
];

function createEducationCard(title, text, category, sourceName, sourceUrl) {
  const card = document.createElement("article");
  card.className = "dashboard-card education-card";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const categoryLabel = document.createElement("p");
  categoryLabel.className = "dashboard-eyebrow";
  categoryLabel.textContent = category;
  const body = document.createElement("p");
  body.textContent = text;
  card.append(categoryLabel, heading, body);
  if (sourceName && sourceUrl) {
    const link = document.createElement("a");
    link.className = "analysis-source-link";
    link.href = sourceUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = `Source: ${sourceName}`;
    card.append(link);
  }
  return card;
}

const mythFactList = document.querySelector("#myth-fact-list");
mythFacts.forEach((item) => {
  const card = document.createElement("article");
  card.className = "dashboard-card education-card myth-card";
  card.innerHTML = `<p class="dashboard-eyebrow">HEALTH STATEMENT</p><h3>${item.statement}</h3>`;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn-outline";
  button.textContent = "Reveal answer";
  const answer = document.createElement("div");
  answer.hidden = true;
  answer.innerHTML = `<p><strong>${item.fact ? "Fact" : "Myth"}</strong></p><p>${item.explanation}</p><a class="analysis-source-link" href="${item.url}" target="_blank" rel="noopener noreferrer">Source: ${item.source}</a>`;
  button.addEventListener("click", () => {
    answer.hidden = false;
    button.hidden = true;
  });
  card.append(button, answer);
  mythFactList.append(card);
});

const factsList = document.querySelector("#facts-list");
facts.forEach((item) => {
  factsList.append(createEducationCard(item.title, item.text, item.category, item.source, item.url));
});

function renderGlossary(query = "") {
  const normalized = query.trim().toLowerCase();
  const list = document.querySelector("#glossary-list");
  list.replaceChildren();
  glossaryTerms
    .filter((item) => `${item.term} ${item.category} ${item.definition}`.toLowerCase().includes(normalized))
    .forEach((item) => {
      const card = createEducationCard(item.term, `${item.definition} ${item.why} Example: ${item.example}`, item.category, item.source, item.url);
      list.append(card);
    });
  if (!list.children.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No matching health terms.";
    list.append(empty);
  }
}

document.querySelector("#glossary-search").addEventListener("input", (event) => renderGlossary(event.target.value));
renderGlossary();

const courses = [
  { title: "Understanding Basic Health Measurements", intro: "Learn how measurements are calculated and compared.", lessons: "BMI, entered values, reference ranges", takeaways: "A number needs context and limitations." },
  { title: "Understanding Sleep and Rest", intro: "Explore age-based sleep context and regular routines.", lessons: "Sleep duration, consistency, sleep hygiene", takeaways: "Duration is only one part of sleep health." },
  { title: "Understanding Hydration", intro: "Learn why hydration needs are individual.", lessons: "Fluid sources, climate, activity", takeaways: "No single glass count fits everyone." },
  { title: "Understanding Physical Activity", intro: "Understand weekly activity and strength guidance.", lessons: "Intensity, aerobic movement, strength", takeaways: "Activity quality and frequency both matter." },
];

const coursesList = document.querySelector("#courses-list");
courses.forEach((course) => {
  coursesList.append(createEducationCard(course.title, `${course.intro} Lessons: ${course.lessons}. Key takeaway: ${course.takeaways}`, "SHORT COURSE", "HealthSphere Wellness Guidelines", "https://github.com/rishikkushwaha/HealthSphere/blob/health-research/research/wellness-guidelines.md"));
});

const resources = [
  { title: "Physical Activity Guidelines", organisation: "World Health Organization", description: "Official physical activity recommendations and practical guidance.", topic: "Physical activity", url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity" },
  { title: "About Sleep", organisation: "Centers for Disease Control and Prevention", description: "Sleep duration and sleep-health guidance.", topic: "Sleep", url: "https://www.cdc.gov/sleep/about/index.html" },
  { title: "Water and Healthier Drinks", organisation: "Centers for Disease Control and Prevention", description: "General hydration and beverage guidance.", topic: "Hydration", url: "https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html" },
  { title: "Adult BMI Categories", organisation: "Centers for Disease Control and Prevention", description: "Official adult BMI category information and limitations.", topic: "BMI", url: "https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html" },
];

const resourcesList = document.querySelector("#resources-list");
resources.forEach((resource) => {
  const card = createEducationCard(resource.title, `${resource.description} Organisation: ${resource.organisation}. Topic: ${resource.topic}.`, "OFFICIAL HEALTH RESOURCE", resource.organisation, resource.url);
  resourcesList.append(card);
});

const challengeComplete = document.querySelector("#challenge-complete");
const challengeStatus = document.querySelector("#challenge-status");

function updateChallengeStatus() {
  const complete = localStorage.getItem("healthsphere-weekly-challenge") === "complete";
  challengeComplete.disabled = complete;
  challengeComplete.textContent = complete ? "Completed" : "Mark this challenge complete";
  challengeStatus.textContent = complete ? "This week's challenge is complete. Completion is educational and does not guarantee health improvements." : "Not completed";
}

challengeComplete.addEventListener("click", () => {
  localStorage.setItem("healthsphere-weekly-challenge", "complete");
  updateChallengeStatus();
});
updateChallengeStatus();

const vitalTypeGrid = document.querySelector("#vital-type-grid");
const vitalEntryCard = document.querySelector("#vital-entry-card");
const vitalFields = document.querySelector("#vital-fields");
const vitalForm = document.querySelector("#vital-entry-form");
const vitalFormTitle = document.querySelector("#vital-form-title");
const vitalFormError = document.querySelector("#vital-form-error");
const vitalCancelButton = document.querySelector("#vital-cancel");
const vitalHistoryList = document.querySelector("#vital-history-list");
const vitalHistoryEmpty = document.querySelector("#vital-history-empty");
const vitalChartType = document.querySelector("#vital-chart-type");
const vitalChartContext = document.querySelector("#vital-chart-context");
const vitalTrendChart = document.querySelector("#vital-trend-chart");
const vitalRecords = [];
let selectedVitalType = "bloodPressure";

const vitalLabels = {
  bloodPressure: "Blood pressure",
  bloodSugar: "Blood sugar",
  heartRate: "Heart rate",
  spo2: "SpO2",
  temperature: "Body temperature",
  respiratoryRate: "Respiratory rate",
};

const vitalTypeDetails = {
  bloodPressure: {
    unit: "mmHg",
    description: "Track the two numbers from your blood pressure monitor.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13h3l2-5 4 9 2-4h5"/><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
  },
  bloodSugar: {
    unit: "mg/dL or mmol/L",
    description: "Record a meter reading with its meal-time context.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s-6 6.6-6 11a6 6 0 0 0 12 0c0-4.4-6-11-6-11Z"/><path d="M9.5 14h5"/></svg>',
  },
  heartRate: {
    unit: "BPM",
    description: "Note your pulse at rest or after activity.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/><path d="M4.5 12h4l1.5-3 3 6 1.5-3h5"/></svg>',
  },
  spo2: {
    unit: "%",
    description: "Record oxygen saturation from a pulse oximeter.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3v5a5 5 0 0 0 10 0V3"/><path d="M7 3H4v4a8 8 0 0 0 16 0V3h-3"/><path d="M12 11v5"/><path d="M9.5 16h5"/></svg>',
  },
  temperature: {
    unit: "°C or °F",
    description: "Log temperature with the unit and measurement site.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 14.8V5a3 3 0 0 0-6 0v9.8a5 5 0 1 0 6 0Z"/><path d="M11 8v9"/><path d="M11 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/></svg>',
  },
  respiratoryRate: {
    unit: "breaths/min",
    description: "Count breaths at rest or after activity.",
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v8"/><path d="M12 11c-2-3-4-4-6-3-2 1-3 4-3 8 0 2 1 4 4 4 3 0 5-2 5-5"/><path d="M12 11c2-3 4-4 6-3 2 1 3 4 3 8 0 2-1 4-4 4-3 0-5-2-5-5"/></svg>',
  },
};

function localDateTimeValue(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function vitalFieldsMarkup(type) {
  const shared = `
    <div class="field-group">
      <label for="vital-recorded-at">Date and time</label>
      <input id="vital-recorded-at" name="recordedAtLocal" type="datetime-local" value="${localDateTimeValue()}" required />
    </div>
    <div class="field-group">
      <label for="vital-age">Age at reading (optional)</label>
      <input id="vital-age" name="age" type="number" min="1" max="120" step="1" inputmode="numeric" />
      <small>Age is used only when a source requires age context.</small>
    </div>`;
  const fields = {
    bloodPressure: `
      <div class="field-group"><label for="vital-systolic">Systolic pressure (mmHg)</label><input id="vital-systolic" name="systolic" type="number" min="30" max="300" step="any" inputmode="decimal" placeholder="e.g. 120" required /><small>Enter the upper number shown on your monitor.</small></div>
      <div class="field-group"><label for="vital-diastolic">Diastolic pressure (mmHg)</label><input id="vital-diastolic" name="diastolic" type="number" min="10" max="200" step="any" inputmode="decimal" required /></div>`,
    bloodSugar: `
      <div class="field-group"><label for="vital-value">Blood glucose</label><input id="vital-value" name="value" type="number" min="0.1" max="2000" step="any" inputmode="decimal" placeholder="e.g. 100" required /><small>Enter the number and unit shown by your meter.</small></div>
      <div class="field-group"><label for="vital-unit">Unit</label><select id="vital-unit" name="unit"><option value="mg/dL">mg/dL</option><option value="mmol/L">mmol/L</option></select></div>
      <div class="field-group"><label for="vital-context">Measurement context</label><select id="vital-context" name="context"><option value="fasting">Fasting</option><option value="beforeMeal">Before meal</option><option value="afterMeal">After meal</option><option value="random">Random</option></select></div>`,
    heartRate: `
      <div class="field-group"><label for="vital-value">Heart rate (BPM)</label><input id="vital-value" name="value" type="number" min="1" max="300" step="1" inputmode="numeric" placeholder="e.g. 72" required /><small>For a resting reading, sit quietly for at least 10 minutes first.</small></div>
      <div class="field-group"><label for="vital-context">Measurement context</label><select id="vital-context" name="context"><option value="resting">Resting</option><option value="afterActivity">After activity</option></select></div>`,
    spo2: `
      <div class="field-group"><label for="vital-value">Oxygen saturation (%)</label><input id="vital-value" name="value" type="number" min="1" max="100" step="0.1" inputmode="decimal" placeholder="e.g. 98" required /><small>Keep still and follow your device instructions; home readings can vary.</small></div>`,
    temperature: `
      <div class="field-group"><label for="vital-value">Temperature</label><input id="vital-value" name="value" type="number" min="20" max="122" step="0.1" inputmode="decimal" placeholder="e.g. 37" required /></div>
      <div class="field-group"><label for="vital-unit">Unit</label><select id="vital-unit" name="unit"><option value="°C">°C</option><option value="°F">°F</option></select></div>
      <div class="field-group"><label for="vital-site">Measurement site</label><select id="vital-site" name="site"><option value="oral">Oral</option><option value="ear">Ear</option><option value="armpit">Armpit</option><option value="forehead">Forehead</option><option value="rectal">Rectal</option></select></div>
      <div class="field-group"><label for="vital-context">Measurement context</label><select id="vital-context" name="context"><option value="resting">Resting</option><option value="afterActivity">After activity</option></select></div>`,
    respiratoryRate: `
      <div class="field-group"><label for="vital-value">Respiratory rate (breaths per minute)</label><input id="vital-value" name="value" type="number" min="1" max="100" step="1" inputmode="numeric" placeholder="e.g. 16" required /><small>Count breaths for one full minute.</small></div>
      <div class="field-group"><label for="vital-context">Measurement context</label><select id="vital-context" name="context"><option value="resting">Resting</option><option value="afterActivity">After activity</option></select></div>`,
  };
  return `${fields[type]}${shared}`;
}

function renderVitalFields() {
  const type = selectedVitalType;
  vitalFormTitle.textContent = `Add ${vitalLabels[type].toLowerCase()} reading`;
  vitalFields.innerHTML = vitalFieldsMarkup(type);
  const unitSelect = vitalFields.querySelector("#vital-unit");
  const valueInput = vitalFields.querySelector("#vital-value");
  if (unitSelect && valueInput && type === "bloodSugar") {
    const updateGlucoseInputRange = () => {
      const mmol = unitSelect.value === "mmol/L";
      valueInput.min = mmol ? "0.1" : "1";
      valueInput.max = mmol ? "111" : "2000";
    };
    unitSelect.addEventListener("change", updateGlucoseInputRange);
    updateGlucoseInputRange();
  }
  if (unitSelect && valueInput && type === "temperature") {
    const updateTemperatureInputRange = () => {
      const fahrenheit = unitSelect.value === "°F";
      valueInput.min = fahrenheit ? "68" : "20";
      valueInput.max = fahrenheit ? "122" : "50";
    };
    unitSelect.addEventListener("change", updateTemperatureInputRange);
    updateTemperatureInputRange();
  }
}

function renderVitalTiles() {
  vitalTypeGrid.replaceChildren();
  Object.entries(vitalLabels).forEach(([type, label]) => {
    const tile = document.createElement("article");
    tile.className = "vital-type-card";
    const icon = document.createElement("span");
    icon.className = "vital-tile-icon";
    icon.innerHTML = vitalTypeDetails[type].icon;
    const title = document.createElement("h2");
    title.textContent = label;
    const unit = document.createElement("p");
    unit.className = "vital-tile-unit";
    unit.textContent = vitalTypeDetails[type].unit;
    const description = document.createElement("p");
    description.className = "vital-tile-description";
    description.textContent = vitalTypeDetails[type].description;
    const latest = [...vitalRecords]
      .filter((record) => record.type === type)
      .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];
    const latestReading = document.createElement("p");
    latestReading.className = "vital-tile-latest";
    latestReading.textContent = latest ? `Latest: ${latest.valueText}` : "No reading in this page session yet";
    const addButton = document.createElement("button");
    addButton.type = "button";
    addButton.className = "btn-outline vital-tile-add";
    addButton.textContent = "Add reading";
    addButton.setAttribute("aria-label", `Add ${label} reading`);
    addButton.addEventListener("click", () => {
      selectedVitalType = type;
      renderVitalFields();
      vitalTypeGrid.hidden = true;
      vitalEntryCard.hidden = false;
      vitalFormError.hidden = true;
      vitalEntryCard.scrollIntoView({ behavior: "smooth", block: "start" });
      vitalFields.querySelector('input[type="number"]:not([name="age"])')?.focus();
    });
    tile.append(icon, title, unit, description, latestReading, addButton);
    vitalTypeGrid.append(tile);
  });
}

function closeVitalForm() {
  vitalForm.reset();
  vitalEntryCard.hidden = true;
  vitalTypeGrid.hidden = false;
  vitalFormError.hidden = true;
  vitalFormError.textContent = "";
}

vitalCancelButton.addEventListener("click", closeVitalForm);
renderVitalTiles();

function createVitalHistoryCard(record) {
  const card = document.createElement("article");
  card.className = "vital-record-card";
  const heading = document.createElement("div");
  heading.className = "vital-record-heading";
  const title = document.createElement("h3");
  title.textContent = vitalLabels[record.type];
  const recordedTime = document.createElement("time");
  recordedTime.dateTime = record.recordedAt;
  recordedTime.textContent = new Date(record.recordedAt).toLocaleString();
  heading.append(title, recordedTime);

  const reading = document.createElement("p");
  reading.className = "vital-reading-value";
  reading.textContent = record.valueText;

  const interpretationLabel = document.createElement("p");
  interpretationLabel.className = "vital-result-caption";
  interpretationLabel.textContent = "Current interpretation";
  const result = document.createElement("p");
  result.className = "vital-result-label";
  result.dataset.rangeStatus = record.rangeStatus || "unavailable";
  result.textContent = record.interpretation;

  const details = document.createElement("div");
  details.className = "vital-result-details";
  [
    ["General range assessment", record.rangeAssessment],
    ["Reference", record.referenceRange],
    ["What it means", record.explanation],
    ["Precautions / repeat advice", record.guidance],
    ["When to seek care", record.whenToSeekCare],
    ["Limitations", record.limitation],
  ].filter(([, text]) => text).forEach(([label, text]) => {
    const row = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${label}: `;
    row.append(strong, document.createTextNode(text));
    details.append(row);
  });

  const footer = document.createElement("div");
  footer.className = "vital-record-footer";
  const source = document.createElement("a");
  source.href = record.source.url;
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  source.textContent = `Source: ${record.source.name}`;
  const sourceLinks = [source, ...(record.additionalSources || []).map((item) => {
    const additionalSource = document.createElement("a");
    additionalSource.href = item.url;
    additionalSource.target = "_blank";
    additionalSource.rel = "noopener noreferrer";
    additionalSource.textContent = `Source: ${item.name}`;
    return additionalSource;
  })];
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn-outline vital-remove";
  remove.textContent = "Remove";
  remove.setAttribute("aria-label", `Remove ${vitalLabels[record.type]} reading from ${recordedTime.textContent}`);
  remove.addEventListener("click", () => {
    const index = vitalRecords.findIndex((item) => item.id === record.id);
    if (index >= 0) vitalRecords.splice(index, 1);
    renderVitalHistory();
    renderVitalTiles();
  });
  footer.append(...sourceLinks, remove);
  card.append(heading, reading, interpretationLabel, result, details, footer);
  return card;
}

function renderVitalHistory() {
  const orderedTypes = Object.keys(vitalLabels);
  vitalHistoryList.replaceChildren();
  const sortedRecords = [...vitalRecords].sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
  vitalHistoryEmpty.hidden = sortedRecords.length > 0;

  orderedTypes.forEach((type) => {
    const records = sortedRecords.filter((record) => record.type === type);
    if (!records.length) return;
    const group = document.createElement("section");
    group.className = "vital-history-group";
    const heading = document.createElement("h3");
    heading.textContent = `${vitalLabels[type]} · ${records.length}`;
    group.append(heading, ...records.map(createVitalHistoryCard));
    vitalHistoryList.append(group);
  });
  renderVitalTrend();
}

vitalForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!vitalForm.reportValidity()) return;
  vitalFormError.hidden = true;

  const values = Object.fromEntries(new FormData(vitalForm).entries());
  const recordedAt = new Date(values.recordedAtLocal);
  if (!Number.isFinite(recordedAt.getTime())) {
    vitalFormError.textContent = "Enter a valid measurement date and time.";
    vitalFormError.hidden = false;
    return;
  }
  const payload = {
    ...values,
    type: selectedVitalType,
    recordedAt: recordedAt.toISOString(),
  };
  delete payload.recordedAtLocal;
  if (payload.age === "") delete payload.age;
  else if (payload.age !== undefined) payload.age = Number(payload.age);

  ["value", "systolic", "diastolic"].forEach((name) => {
    if (payload[name] !== undefined) payload[name] = Number(payload[name]);
  });

  const numericInput = vitalFields.querySelector('input[type="number"]:not([name="age"])');
  if (numericInput && !Number.isFinite(numericInput.valueAsNumber)) {
    vitalFormError.textContent = "Enter a valid numeric reading.";
    vitalFormError.hidden = false;
    return;
  }

  const submitButton = vitalForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const data = await postToolEndpoint("/api/vitals-analysis", payload);
    vitalRecords.push({ ...data.result, id: crypto.randomUUID() });
    renderVitalHistory();
    renderVitalTiles();
    closeVitalForm();
    vitalFormError.hidden = true;
    vitalHistoryList.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    vitalFormError.textContent = error.message;
    vitalFormError.hidden = false;
  } finally {
    submitButton.disabled = false;
  }
});

function chartContexts(type) {
  if (type === "bloodSugar") {
    return [["fasting", "Fasting"], ["beforeMeal", "Before meal"], ["afterMeal", "After meal"], ["random", "Random"]];
  }
  if (type === "heartRate" || type === "respiratoryRate") {
    return [["resting", "Resting"], ["afterActivity", "After activity"]];
  }
  if (type === "temperature") {
    return ["oral", "ear", "armpit", "forehead", "rectal"].flatMap((site) => [
      [`${site}|resting`, `${site[0].toUpperCase()}${site.slice(1)} · resting`],
      [`${site}|afterActivity`, `${site[0].toUpperCase()}${site.slice(1)} · after activity`],
    ]);
  }
  return [];
}

function updateVitalChartContexts() {
  const contexts = chartContexts(vitalChartType.value);
  vitalChartContext.replaceChildren(...contexts.map(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }));
  vitalChartContext.hidden = contexts.length === 0;
  renderVitalTrend();
}

function renderVitalTrend() {
  if (!vitalTrendChart) return;
  const type = vitalChartType.value;
  const context = vitalChartContext.value;
  const records = vitalRecords
    .filter((record) => {
      if (record.type !== type || !context) return record.type === type;
      if (type === "temperature") {
        return `${record.context}|${record.reading.activityContext}` === context;
      }
      return record.context === context;
    })
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  vitalTrendChart.replaceChildren();
  if (records.length < 2) {
    vitalTrendChart.textContent = `Add at least two ${context ? `${context} ` : ""}${vitalLabels[type].toLowerCase()} readings to see a trend.`;
    return;
  }

  const series = type === "bloodPressure"
    ? [
      { key: "systolic", label: "Systolic", color: "#315B49" },
      { key: "diastolic", label: "Diastolic", color: "#8A6B45" },
    ]
    : [{ key: "chartValue", label: type === "temperature" ? "°C" : (records[0].reading.unit || ""), color: "#315B49" }];
  const values = series.flatMap((item) => records.map((record) => (
    item.key === "chartValue" ? record.chartValue : record.chartValue[item.key]
  )));
  let minimum = Math.min(...values);
  let maximum = Math.max(...values);
  if (minimum === maximum) {
    minimum -= 1;
    maximum += 1;
  }
  const width = 680;
  const height = 220;
  const padding = { top: 20, right: 24, bottom: 38, left: 48 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const x = (index) => padding.left + (records.length === 1 ? 0 : (index / (records.length - 1)) * plotWidth);
  const y = (value) => padding.top + ((maximum - value) / (maximum - minimum)) * plotHeight;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${vitalLabels[type]} readings trend`);

  const baseline = document.createElementNS(svg.namespaceURI, "line");
  baseline.setAttribute("x1", String(padding.left));
  baseline.setAttribute("x2", String(width - padding.right));
  baseline.setAttribute("y1", String(height - padding.bottom));
  baseline.setAttribute("y2", String(height - padding.bottom));
  baseline.setAttribute("stroke", "#cbd7cd");
  svg.append(baseline);

  series.forEach((item) => {
    const polyline = document.createElementNS(svg.namespaceURI, "polyline");
    const points = records.map((record, index) => {
      const value = item.key === "chartValue" ? record.chartValue : record.chartValue[item.key];
      return `${x(index)},${y(value)}`;
    }).join(" ");
    polyline.setAttribute("points", points);
    polyline.setAttribute("fill", "none");
    polyline.setAttribute("stroke", item.color);
    polyline.setAttribute("stroke-width", "3");
    svg.append(polyline);
    const legend = document.createElement("span");
    legend.className = "vital-chart-legend";
    legend.style.setProperty("--legend-color", item.color);
    legend.textContent = item.label;
    vitalTrendChart.append(legend);
  });

  const dateLabels = [records[0], records[records.length - 1]];
  dateLabels.forEach((record, index) => {
    const label = document.createElementNS(svg.namespaceURI, "text");
    label.setAttribute("x", String(index === 0 ? padding.left : width - padding.right));
    label.setAttribute("y", String(height - 10));
    label.setAttribute("text-anchor", index === 0 ? "start" : "end");
    label.textContent = new Date(record.recordedAt).toLocaleDateString();
    svg.append(label);
  });
  vitalTrendChart.prepend(svg);
}

vitalChartType.addEventListener("change", updateVitalChartContexts);
vitalChartContext.addEventListener("change", renderVitalTrend);
updateVitalChartContexts();

document.querySelector("#weekly-report-download").addEventListener("click", () => {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  const recent = vitalRecords
    .filter((record) => {
      const date = Date.parse(record.recordedAt);
      return date >= start.getTime() && date <= end.getTime();
    })
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const csvCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = [
    ["HealthSphere weekly report", `From ${start.toISOString()}`, `To ${end.toISOString()}`],
    ["Reporting window", "Rolling 7 days"],
    ["Summary", "No averages or combined context summaries are calculated."],
    ["Weight", "Unavailable: no weight history is collected by this monitoring feature."],
    [],
    ["Reading counts by measurement and context"],
    ["Measurement", "Context", "Count"],
  ];
  Object.keys(vitalLabels).forEach((type) => {
    const matches = recent.filter((record) => record.type === type);
    if (type === "bloodSugar") {
      ["fasting", "beforeMeal", "afterMeal", "random"].forEach((context) => {
        rows.push([vitalLabels[type], context, matches.filter((record) => record.context === context).length]);
      });
    } else {
      rows.push([vitalLabels[type], "", matches.length]);
    }
  });
  rows.push(
    [],
    ["Measurement", "Date and time (UTC)", "Reading", "Context/site", "Age at reading", "Current interpretation", "General range assessment", "Reference", "Explanation", "Precautions / repeat advice", "When to seek care", "Limitations", "Sources", "Source URLs"],
  );
  Object.keys(vitalLabels).forEach((type) => {
    const matches = recent.filter((record) => record.type === type);
    if (matches.length === 0) {
      rows.push([vitalLabels[type], "No readings in reporting period"]);
    } else {
      matches.forEach((record) => rows.push([
        vitalLabels[type],
        record.recordedAt,
        record.valueText,
        type === "temperature"
          ? `${record.reading.site}; ${record.reading.activityContext}`
          : record.context,
        record.ageAtReading ?? "",
        record.interpretation,
        record.rangeAssessment,
        record.referenceRange,
        record.explanation,
        record.guidance,
        record.whenToSeekCare,
        record.limitation,
        [record.source, ...(record.additionalSources || [])].map((item) => item.name).join("; "),
        [record.source, ...(record.additionalSources || [])].map((item) => item.url).join("; "),
      ]));
    }
  });
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = `healthsphere-weekly-report-${end.toISOString().slice(0, 10)}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  document.querySelector("#vital-report-status").textContent = recent.length
    ? `Report downloaded for ${start.toLocaleString()} to ${end.toLocaleString()}. It contains ${recent.length} reading(s) from this page session.`
    : `Report downloaded for ${start.toLocaleString()} to ${end.toLocaleString()}; no readings were recorded in this page session during the period.`;
});