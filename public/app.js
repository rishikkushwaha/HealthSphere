const authView = document.querySelector("#auth-view");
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

const wellnessDashboard = document.querySelector("#wellness-dashboard");
const wellnessForm = document.querySelector("#wellness-form");
const wellnessSubmitBtn = document.querySelector("#wellness-submit-btn");
const sampleBtn = document.querySelector("#sample-btn");
const resultSection = document.querySelector("#result");
const resultStatus = document.querySelector("#result-status");
const insightList = document.querySelector("#insight-list");
const disclaimer = document.querySelector("#disclaimer");

const sleepInput = document.querySelector("#sleepHours");
const activityInput = document.querySelector("#activityMinutes");
const waterInput = document.querySelector("#waterGlasses");
const metricSleep = document.querySelector("#metric-sleep");
const metricActivity = document.querySelector("#metric-activity");
const metricWater = document.querySelector("#metric-water");

const MVP_ROLE = "patient";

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
  authView.hidden = true;
}

function setGuestState() {
  sessionBadge.textContent = "Guest Access";
  sessionBadge.classList.remove("is-authenticated");
  userGreeting.textContent = "";
  userGreeting.hidden = true;
  logoutBtn.hidden = true;
  backToTopLink.hidden = false;
  authView.hidden = false;
}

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

    wellnessDashboard.scrollIntoView({ behavior: "smooth" });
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

sampleBtn.addEventListener("click", () => {
  document.querySelector("#age").value = "24";
  sleepInput.value = "7.5";
  activityInput.value = "150";
  waterInput.value = "8";

  updateMetricPreview();
});

wellnessForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(wellnessForm);
  const values = Object.fromEntries(formData.entries());

  wellnessSubmitBtn.disabled = true;

  try {
    const response = await fetch("/api/wellness-check", {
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

    resultSection.classList.remove("is-error");
    resultStatus.textContent = "Wellness Insights";

    insightList.replaceChildren(
      ...data.insights.map((insight) => {
        const item = document.createElement("li");
        item.textContent = insight;
        return item;
      }),
    );

    disclaimer.textContent = data.disclaimer;
    resultSection.hidden = false;
  } catch (error) {
    resultSection.classList.add("is-error");
    resultStatus.textContent = "Validation Error";
    insightList.replaceChildren();
    disclaimer.textContent = error.message;
    resultSection.hidden = false;
  } finally {
    wellnessSubmitBtn.disabled = false;
  }
});