const form = document.querySelector("#wellness-form");
const sampleBtn = document.querySelector("#sample-btn");
const submitBtn = document.querySelector("#submit-btn");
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

function updateMetricPreview() {
  metricSleep.textContent = sleepInput.value !== "" ? `${sleepInput.value} hrs/night` : "— hrs/night";
  metricActivity.textContent = activityInput.value !== "" ? `${activityInput.value} min/wk` : "— min/wk";
  metricWater.textContent = waterInput.value !== "" ? `${waterInput.value} glasses/day` : "— glasses/day";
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

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(form);
  const values = Object.fromEntries(formData.entries());
  submitBtn.disabled = true;

  try {
    const response = await fetch("/api/wellness-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Something went wrong. Please try again.");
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
    submitBtn.disabled = false;
  }
});
