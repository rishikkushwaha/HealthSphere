const express = require("express");
const path = require("path");

const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function toNumber(value) {
  return typeof value === "number" ? value : Number(value);
}

function isBetween(value, minimum, maximum) {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

app.post("/api/login", (request, response) => {
  const role = request.body.role === "doctor" ? "doctor" : "patient";
  const identifier = typeof request.body.identifier === "string" ? request.body.identifier.trim() : "";
  const password = typeof request.body.password === "string" ? request.body.password : "";

  if (!identifier) {
    return response.status(400).json({
      error: "Please enter your email or mobile number.",
    });
  }

  if (password.length < 4) {
    return response.status(400).json({
      error: "Password must be at least 4 characters long.",
    });
  }

  return response.json({
    ok: true,
    role,
    roleLabel: role === "doctor" ? "Doctor / Hospital Portal" : "Patient / User Portal",
    identifier,
  });
});

app.post("/api/wellness-check", (request, response) => {
  const age = toNumber(request.body.age);
  const sleepHours = toNumber(request.body.sleepHours);
  const activityMinutes = toNumber(request.body.activityMinutes);
  const waterGlasses = toNumber(request.body.waterGlasses);

  if (
    !isBetween(age, 13, 120) ||
    !isBetween(sleepHours, 0, 24) ||
    !isBetween(activityMinutes, 0, 10080) ||
    !isBetween(waterGlasses, 0, 30)
  ) {
    return response.status(400).json({
      error: "Please enter realistic values for every field.",
    });
  }

  const insights = [];

  if (sleepHours < 7) {
    insights.push("Your sleep entry is below seven hours. Try a regular bedtime routine and discuss persistent sleep concerns with a qualified professional.");
  } else {
    insights.push("Your sleep entry is within a commonly recommended range for many adults. Consistency matters too.");
  }

  if (activityMinutes < 150) {
    insights.push("Your weekly activity is below the common 150-minute goal for moderate activity. Build up gradually in ways that feel safe for you.");
  } else {
    insights.push("You reached the common 150-minute weekly activity goal. Include rest and choose activity that suits your health needs.");
  }

  if (waterGlasses < 6) {
    insights.push("Consider drinking water regularly through the day. Individual fluid needs vary, especially for people with medical conditions.");
  } else {
    insights.push("You recorded regular water intake. Keep in mind that individual hydration needs can vary.");
  }

  return response.json({
    insights,
    disclaimer: "HealthSphere provides general wellness education only. It does not diagnose conditions or replace medical advice.",
  });
});

app.listen(port, () => {
  console.log(`HealthSphere is running at http://localhost:${port}`);
});
