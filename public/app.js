const authView = document.querySelector("#auth-view");
const portalView = document.querySelector("#portal-view");

const roleTabs = document.querySelectorAll(".role-tab");
const loginForm = document.querySelector("#login-form");
const identifierInput = document.querySelector("#identifier");
const passwordInput = document.querySelector("#password");
const togglePasswordBtn = document.querySelector("#toggle-password");
const eyeOpenIcon = togglePasswordBtn.querySelector(".eye-open");
const eyeClosedIcon = togglePasswordBtn.querySelector(".eye-closed");
const feedbackEl = document.querySelector("#form-feedback");
const loginBtn = document.querySelector("#login-btn");

const forgotLink = document.querySelector("#forgot-link");
const createAccountLink = document.querySelector("#create-account-link");
const socialButtons = document.querySelectorAll(".btn-social");

const portalRoleBadge = document.querySelector("#portal-role-badge");
const portalWelcome = document.querySelector("#portal-welcome");
const signoutBtn = document.querySelector("#signout-btn");

const wellnessForm = document.querySelector("#wellness-form");
const resultSection = document.querySelector("#result");
const insightList = document.querySelector("#insight-list");
const disclaimer = document.querySelector("#disclaimer");

let selectedRole = "patient";

function showFeedback(message, type = "error") {
  feedbackEl.textContent = message;
  feedbackEl.className = `form-feedback ${type === "info" ? "is-info" : "is-error"}`;
  feedbackEl.hidden = false;
}

function clearFeedback() {
  feedbackEl.hidden = true;
  feedbackEl.textContent = "";
}

roleTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    selectedRole = tab.dataset.role === "doctor" ? "doctor" : "patient";
    roleTabs.forEach((item) => {
      const isSelected = item === tab;
      item.classList.toggle("is-active", isSelected);
      item.setAttribute("aria-selected", String(isSelected));
    });
    identifierInput.placeholder =
      selectedRole === "doctor"
        ? "Enter hospital email or doctor ID"
        : "Enter your email or mobile number";
    clearFeedback();
  });
});

togglePasswordBtn.addEventListener("click", () => {
  const isHidden = passwordInput.type === "password";
  passwordInput.type = isHidden ? "text" : "password";
  togglePasswordBtn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
  togglePasswordBtn.setAttribute("aria-pressed", String(isHidden));
  eyeOpenIcon.hidden = isHidden;
  eyeClosedIcon.hidden = !isHidden;
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFeedback();

  const identifier = identifierInput.value.trim();
  const password = passwordInput.value;

  if (!identifier) {
    showFeedback("Please enter your email or mobile number.");
    identifierInput.focus();
    return;
  }

  if (password.length < 4) {
    showFeedback("Please enter your password (at least 4 characters).");
    passwordInput.focus();
    return;
  }

  loginBtn.disabled = true;

  try {
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: selectedRole,
        identifier,
        password,
        remember: document.querySelector("#remember-me").checked,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to log in. Please try again.");
    }

    portalRoleBadge.textContent = data.roleLabel;
    portalWelcome.textContent = `Signed in as ${data.identifier}`;
    authView.hidden = true;
    portalView.hidden = false;
  } catch (error) {
    showFeedback(error.message);
  } finally {
    loginBtn.disabled = false;
  }
});

forgotLink.addEventListener("click", (event) => {
  event.preventDefault();
  showFeedback(
    "Password reset is a demo placeholder in this MVP. Enter any email/mobile and 4+ character password to preview the portal.",
    "info",
  );
});

createAccountLink.addEventListener("click", (event) => {
  event.preventDefault();
  showFeedback(
    "Account registration is coming soon. For this demo, enter your details above and click Log In.",
    "info",
  );
});

socialButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const provider = button.dataset.provider;
    showFeedback(
      `${provider} sign-in will be connected in a future release. Use the email/mobile login form to continue.`,
      "info",
    );
  });
});

signoutBtn.addEventListener("click", () => {
  portalView.hidden = true;
  authView.hidden = false;
  resultSection.hidden = true;
  passwordInput.value = "";
  clearFeedback();
});

wellnessForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(wellnessForm);
  const values = Object.fromEntries(formData.entries());

  try {
    const response = await fetch("/api/wellness-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");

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
    insightList.replaceChildren();
    disclaimer.textContent = error.message;
    resultSection.hidden = false;
  }
});
