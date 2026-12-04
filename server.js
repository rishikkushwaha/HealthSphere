"use strict";

const express        = require("express");
const path           = require("path");
const bcrypt         = require("bcrypt");
const session        = require("express-session");
const BetterSQLite3Store = require("./db/session-store");

// ---------------------------------------------------------------------------
// App factory
// ---------------------------------------------------------------------------
//
// createApp(db, sessionSecret, options) builds and returns the configured
// Express application without binding to any port.  Keeping construction and
// listening separate lets tests import the app, inject an in-memory database,
// and bind to an OS-assigned port without touching data/healthsphere.db.
//
// options:
//   bcryptRounds {number} – override the bcrypt cost factor.
//                           Tests set this to 1 for speed; production always
//                           uses BCRYPT_ROUNDS (12).  Never pass a low value
//                           outside of the test environment.

function createApp(db, sessionSecret, options = {}) {

const app = express();

// ---------------------------------------------------------------------------
// Auth helpers
// ---------------------------------------------------------------------------

/**
 * Validation constants shared by register and login.
 *
 * EMAIL_RE  – RFC-5322-lite: local-part @ domain.tld. Applied to the
 *             lowercased identifier so casing doesn't affect detection.
 * MOBILE_RE – E.164-compatible: optional + then 7–15 digits.
 * BCRYPT_ROUNDS – cost factor 12 (~300 ms per hash on commodity hardware).
 */
const EMAIL_RE      = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_RE     = /^\+?[0-9]{7,15}$/;
const BCRYPT_ROUNDS = typeof options.bcryptRounds === "number" ? options.bcryptRounds : 12;
// bcrypt silently ignores bytes beyond position 72 (Blowfish key-schedule limit).
// Passwords are compared against their UTF-8 byte representation, so this limit
// must be checked in bytes, not characters.  Buffer.byteLength handles multi-byte
// characters correctly (e.g. a single '€' is 3 bytes).
const BCRYPT_MAX_BYTES = 72;


// ---------------------------------------------------------------------------
// Session middleware
// ---------------------------------------------------------------------------

app.use(
  session({
    store:             new BetterSQLite3Store(db),
    secret:            sessionSecret,
    resave:            false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      // secure: true in production sends the cookie only over HTTPS.
      // localhost does not use HTTPS, so secure must be false there.
      secure:   process.env.NODE_ENV === "production",
      sameSite: "lax",
      // 24-hour session lifetime.
      maxAge:   24 * 60 * 60 * 1000,
    },
  })
);

// ---------------------------------------------------------------------------
// Core middleware
// ---------------------------------------------------------------------------

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------------------------------------------------------------------------
// Helper functions – wellness-check
// ---------------------------------------------------------------------------

/**
 * parseField
 *
 * Converts a raw value from request.body into a number.
 *
 * Returns NaN (which fails every isBetween() check) for:
 *   - absent values: undefined, null
 *   - empty string: ""
 *   - whitespace-only strings: "  ", "\t", etc. — Number("  ") is 0, which
 *     would silently pass range checks as if the user had entered zero
 *   - non-numeric types that JavaScript coerces surprisingly:
 *       true  → 1, false → 0, [7] → 7
 *     Booleans, arrays, and objects are never valid wellness field values,
 *     so reject them explicitly rather than relying on accident.
 *
 * Accepts:
 *   - actual numbers:          7, 7.5
 *   - numeric strings:         "7", "7.5"
 *   - padded numeric strings:  "  7  " (Number() strips surrounding space)
 */
function parseField(value) {
  // Reject absent values and empty string.
  if (value === undefined || value === null || value === "") {
    return NaN;
  }
  // Reject booleans — true coerces to 1, false to 0, both misleading.
  if (typeof value === "boolean") {
    return NaN;
  }
  // Reject arrays and objects — [7] coerces to 7, {} to NaN by accident.
  // We want an explicit rejection, not a type-coercion lottery.
  if (typeof value === "object") {
    return NaN;
  }
  // Reject whitespace-only strings — Number("   ") is 0, not NaN.
  if (typeof value === "string" && value.trim() === "") {
    return NaN;
  }
  return typeof value === "number" ? value : Number(value);
}

/**
 * isBetween – true only when value is a finite number inside [min, max].
 */
function isBetween(value, minimum, maximum) {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

/**
 * isWholeNumber – true when value is finite with no fractional part.
 */
function isWholeNumber(value) {
  return Number.isFinite(value) && value % 1 === 0;
}

/**
 * isHalfIncrement – true when fractional part is .0 or .5 (e.g. 6, 6.5, 7).
 */
function isHalfIncrement(value) {
  return Number.isFinite(value) && (value * 2) % 1 === 0;
}

/**
 * requireAuth
 *
 * Middleware that guards routes requiring a valid session.
 * Routes applied to this middleware return 401 when no session exists.
 * The public wellness and health-analysis endpoints deliberately do NOT use
 * this middleware, keeping them accessible to guests.
 */
function requireAuth(request, response, next) {
  if (request.session && request.session.userId) {
    return next();
  }
  return response.status(401).json({ error: "Authentication required." });
}

const HEALTH_SOURCES = Object.freeze({
  adultBmi: {
    name: "CDC: Adult BMI Categories",
    url: "https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html",
  },
  youthBmi: {
    name: "CDC: Child and Teen BMI Categories",
    url: "https://www.cdc.gov/bmi/child-teen-calculator/bmi-categories.html",
  },
  sleep: {
    name: "CDC: About Sleep",
    url: "https://www.cdc.gov/sleep/about/index.html",
  },
  adultActivity: {
    name: "CDC: Adult Activity Guidelines",
    url: "https://www.cdc.gov/physical-activity-basics/guidelines/adults.html",
  },
  youthActivity: {
    name: "CDC: Child Activity Guidelines",
    url: "https://www.cdc.gov/physical-activity-basics/guidelines/children.html",
  },
  hydration: {
    name: "CDC: About Water and Healthier Drinks",
    url: "https://www.cdc.gov/healthy-weight-growth/water-healthy-drinks/index.html",
  },
  sleepResearch: {
    name: "Kunal Pandey: HealthSphere Wellness Guidelines",
    url: "https://github.com/rishikkushwaha/HealthSphere/blob/health-research/research/wellness-guidelines.md",
  },
  bloodPressure: {
    name: "American Heart Association: Understanding Blood Pressure Readings",
    url: "https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings",
  },
  bloodPressureMeasurement: {
    name: "MedlinePlus: Measuring Blood Pressure",
    url: "https://medlineplus.gov/lab-tests/measuring-blood-pressure/",
  },
  glucose: {
    name: "CDC: Diabetes Testing",
    url: "https://www.cdc.gov/diabetes/diabetes-testing/",
  },
  heartRate: {
    name: "MedlinePlus: Pulse",
    url: "https://medlineplus.gov/ency/article/003399.htm",
  },
  oxygen: {
    name: "FDA: Pulse Oximeters",
    url: "https://www.fda.gov/medical-devices/products-and-medical-procedures/pulse-oximeters",
  },
  oxygenRange: {
    name: "MedlinePlus: Pulse Oximetry",
    url: "https://medlineplus.gov/lab-tests/pulse-oximetry/",
  },
  temperature: {
    name: "MedlinePlus: Vital Signs",
    url: "https://medlineplus.gov/ency/article/002341.htm",
  },
  temperatureMeasurement: {
    name: "MedlinePlus: Temperature Measurement",
    url: "https://medlineplus.gov/ency/article/003400.htm",
  },
  respiratoryRate: {
    name: "MedlinePlus: Vital Signs",
    url: "https://medlineplus.gov/ency/article/002341.htm",
  },
});

function validateWellnessValues(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be valid JSON." };
  }

  const values = {
    age: parseField(body.age),
    sleepHours: parseField(body.sleepHours),
    activityMinutes: parseField(body.activityMinutes),
    waterGlasses: parseField(body.waterGlasses),
  };
  const checks = [
    [Number.isFinite(values.age), "age is required."],
    [isWholeNumber(values.age), "age must be a whole number, for example 20."],
    [isBetween(values.age, 13, 120), "age must be between 13 and 120."],
    [Number.isFinite(values.sleepHours), "sleepHours is required."],
    [isHalfIncrement(values.sleepHours), "sleepHours must be a whole or half-hour number, for example 6, 6.5 or 7."],
    [isBetween(values.sleepHours, 0, 24), "sleepHours must be between 0 and 24."],
    [Number.isFinite(values.activityMinutes), "activityMinutes is required."],
    [isWholeNumber(values.activityMinutes), "activityMinutes must be a whole number, for example 150."],
    [isBetween(values.activityMinutes, 0, 10080), "activityMinutes must be between 0 and 10080."],
    [Number.isFinite(values.waterGlasses), "waterGlasses is required."],
    [isWholeNumber(values.waterGlasses), "waterGlasses must be a whole number, for example 8."],
    [isBetween(values.waterGlasses, 0, 30), "waterGlasses must be between 0 and 30."],
  ];

  const invalidCheck = checks.find(([isValid]) => !isValid);
  return invalidCheck ? { error: invalidCheck[1] } : { values };
}

function createWellnessResults({ age, sleepHours, activityMinutes, waterGlasses }) {
  let sleepRange;
  let sleepInterpretation;

  if (age <= 17) {
    sleepRange = "8–10 hours per day for ages 13–17";
    sleepInterpretation = sleepHours < 8
      ? "Below the CDC recommended range for teens."
      : sleepHours > 10
        ? "Above the CDC recommended range for teens; duration alone does not assess sleep quality or individual needs."
        : "Within the CDC recommended range for teens.";
  } else if (age <= 60) {
    sleepRange = "7 or more hours per day for ages 18–60";
    sleepInterpretation = sleepHours < 7
      ? "Below the CDC recommendation for adults ages 18–60."
      : "Meets the CDC minimum duration recommendation for adults ages 18–60.";
  } else if (age <= 64) {
    sleepRange = "7–9 hours per day for ages 61–64";
    sleepInterpretation = sleepHours < 7 || sleepHours > 9
      ? "Outside the CDC recommended range for adults ages 61–64."
      : "Within the CDC recommended range for adults ages 61–64.";
  } else {
    sleepRange = "7–8 hours per day for ages 65 and older";
    sleepInterpretation = sleepHours < 7 || sleepHours > 8
      ? "Outside the CDC recommended range for adults ages 65 and older."
      : "Within the CDC recommended range for adults ages 65 and older.";
  }

  const activityIsYouth = age <= 17;
  const activityInterpretation = activityIsYouth
    ? "A weekly total alone cannot show whether the daily youth recommendation was met."
    : "This check-in records total minutes, but not intensity or strength-training days, so it cannot determine whether adult guidelines were met.";
  const activityReference = activityIsYouth
    ? "For ages 6–17, CDC recommends at least 60 minutes of moderate-to-vigorous activity each day, including aerobic, muscle-strengthening, and bone-strengthening activity."
    : "For adults, WHO guidance allows 150–300 minutes of moderate activity or 75–150 minutes of vigorous activity each week, plus muscle-strengthening activity on 2 or more days.";

  return [
    {
      key: "sleep",
      title: "Sleep",
      value: `${sleepHours} hours per night`,
      referenceRange: sleepRange,
      interpretation: sleepInterpretation,
      explanation: "This compares sleep duration with an age-based recommendation. It does not measure sleep quality or account for individual health circumstances.",
      nextStep: "A consistent sleep schedule may help. Consider discussing regular sleep concerns with a healthcare professional.",
      whyItMatters: "Regular sleep supports focus, mood and everyday energy.",
      limitation: "Sleep duration alone cannot identify sleep disorders or determine an individual's ideal sleep needs.",
      source: HEALTH_SOURCES.sleep,
      insight: `Sleep: ${sleepInterpretation}`,
    },
    {
      key: "activity",
      title: "Physical activity",
      value: `${activityMinutes} minutes per week`,
      referenceRange: activityReference,
      interpretation: activityInterpretation,
      explanation: "The check-in does not record activity intensity, type, or how activity is spread across the week.",
      nextStep: "Choose activity that suits your ability and preferences. If you have health concerns, seek individualized advice before changing your routine.",
      whyItMatters: "Regular movement supports heart, muscle and bone health.",
      limitation: "A weekly total without intensity or strength-training frequency is insufficient to verify guideline completion.",
      source: activityIsYouth ? HEALTH_SOURCES.youthActivity : HEALTH_SOURCES.adultActivity,
      insight: `Activity: ${activityInterpretation}`,
    },
    {
      key: "hydration",
      title: "Water intake",
      value: `${waterGlasses} glasses per day`,
      referenceRange: "No single glass-count target is applied.",
      interpretation: "A glass count alone is not enough to determine hydration needs.",
      explanation: "Water needs vary with factors such as age, activity, pregnancy or breastfeeding, and health circumstances. Water from food and other beverages also contributes.",
      nextStep: "Consider your overall fluid intake and personal circumstances. Follow clinician guidance if you have been advised to limit fluids.",
      whyItMatters: "Water supports normal body functions, including temperature control and waste removal.",
      limitation: "Glass size and fluid from food or other drinks are not measured.",
      source: HEALTH_SOURCES.hydration,
      insight: "Hydration: Individual fluid needs vary; this glass count is not classified as low or high.",
    },
  ];
}

function createBmiResult({ age, heightCm, weightKg }) {
  const bmi = weightKg / ((heightCm / 100) ** 2);
  const value = `${bmi.toFixed(1)} kg/m²`;

  if (age < 20) {
    return {
      key: "bmi",
      title: "Body mass index (BMI)",
      value,
      referenceRange: "No adult category is applied for ages 13–19.",
      interpretation: "Adult BMI category not applied.",
      explanation: "CDC interpretation for ages 2–19 uses sex-specific BMI-for-age percentiles. This check-in does not collect the information or calculate percentiles needed for that assessment.",
      nextStep: "For an age-appropriate interpretation, use the CDC Child and Teen BMI Calculator or discuss the measurements with a healthcare professional.",
      whyItMatters: "BMI uses height and weight to estimate a weight-to-height relationship.",
      limitation: "It does not measure muscle, fat distribution or health directly and cannot provide a youth percentile from this limited entry.",
      source: HEALTH_SOURCES.youthBmi,
    };
  }

  let category;
  if (bmi < 18.5) {
    category = "Underweight";
  } else if (bmi < 25) {
    category = "Healthy weight";
  } else if (bmi < 30) {
    category = "Overweight";
  } else {
    category = "Obesity";
  }

  return {
    key: "bmi",
    title: "Body mass index (BMI)",
    value,
    referenceRange: "Adult categories (age 20+): underweight <18.5; healthy weight 18.5–<25; overweight 25–<30; obesity ≥30.",
    interpretation: category,
    explanation: "BMI is a screening measure, not a diagnosis. It does not distinguish muscle, bone, and fat, and should be considered alongside other health information.",
    nextStep: "If you have questions about what this screening result means for you, discuss it with a healthcare professional.",
    whyItMatters: "BMI uses height and weight to estimate a weight-to-height relationship.",
    limitation: "BMI does not measure muscle, fat distribution or overall health and may not represent every body type.",
    source: HEALTH_SOURCES.adultBmi,
  };
}

function validateVitalsPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be a JSON object." };
  }

  const allowedTypes = ["bloodPressure", "bloodSugar", "heartRate", "spo2", "temperature", "respiratoryRate"];
  if (!allowedTypes.includes(body.type)) {
    return { error: "Choose a supported vital measurement." };
  }

  if (typeof body.recordedAt !== "string" || !body.recordedAt.trim() || !Number.isFinite(Date.parse(body.recordedAt))) {
    return { error: "Enter a valid measurement date and time." };
  }
  if (Date.parse(body.recordedAt) > Date.now() + 5 * 60 * 1000) {
    return { error: "Measurement date and time cannot be in the future." };
  }

  let age;
  if (body.age !== undefined && body.age !== "") {
    age = parseField(body.age);
    if (!isWholeNumber(age) || !isBetween(age, 1, 120)) {
      return { error: "Age at reading must be a whole number between 1 and 120." };
    }
  }

  let reading;
  let valueText;
  let chartValue;
  let referenceRange = "No universal reference range is applied.";
  let interpretation = "Interpretation unavailable.";
  let explanation = "";
  let guidance = "";
  let limitation = "";
  let source;
  let additionalSources = [];
  let rangeAssessment = "A general range assessment is unavailable for this context.";
  let rangeStatus = "unavailable";
  let whenToSeekCare = "Seek professional medical advice for concerning or worsening symptoms, regardless of the reading.";
  let context = "";

  if (body.type === "bloodPressure") {
    const systolic = parseField(body.systolic);
    const diastolic = parseField(body.diastolic);
    if (!isBetween(systolic, 30, 300) || !isBetween(diastolic, 10, 200) || systolic <= diastolic) {
      return { error: "Enter systolic and diastolic values in supported ranges, with systolic higher than diastolic." };
    }
    reading = { systolic, diastolic, unit: "mmHg" };
    valueText = `${systolic}/${diastolic} mmHg`;
    chartValue = { systolic, diastolic };
    source = HEALTH_SOURCES.bloodPressure;
    explanation = "Systolic is pressure when the heart beats; diastolic is pressure between beats.";
    limitation = "Adult comparison categories do not diagnose a condition. A reading can vary with rest, posture, caffeine, medicines and measurement technique.";
    if (!age || age < 18) {
      rangeAssessment = "Adult reference categories are not applied without adult age context.";
      guidance = "Adult comparison is not shown because an adult reference cannot be safely applied without adult age context.";
      whenToSeekCare = "Seek medical advice for repeated unusual readings or concerning symptoms.";
    } else {
      if (systolic > 180 || diastolic > 120) {
        rangeStatus = "outside";
        interpretation = "This reading is above the AHA severe-reading threshold.";
        rangeAssessment = "Above the AHA severe-reading threshold.";
        referenceRange = "AHA advises rechecking after 1 minute when systolic is higher than 180 mmHg or diastolic is higher than 120 mmHg.";
        guidance = "Repeat after 1 minute. If it remains this high, contact a healthcare professional. If there are serious symptoms such as chest pain, shortness of breath, weakness, numbness, vision changes or difficulty speaking, contact emergency services now.";
        whenToSeekCare = "If the repeat remains above this threshold, contact a healthcare professional. Serious symptoms require emergency services immediately.";
      } else if (systolic >= 140 || diastolic >= 90) {
        rangeStatus = "outside";
        interpretation = "This reading falls in the AHA adult Stage 2 comparison range.";
        rangeAssessment = "Above the AHA optimal adult category.";
        referenceRange = "AHA adult table: systolic 140 mmHg or higher, or diastolic 90 mmHg or higher.";
        guidance = "One reading is not a diagnosis. Repeated elevated readings should be discussed with a healthcare professional.";
        whenToSeekCare = "Discuss repeated elevated readings with a healthcare professional; seek urgent help for serious symptoms.";
      } else if (systolic >= 130 || diastolic >= 80) {
        rangeStatus = "outside";
        interpretation = "This reading falls in the AHA adult Stage 1 comparison range.";
        rangeAssessment = "Above the AHA optimal adult category.";
        referenceRange = "AHA adult table: systolic 130–139 mmHg, or diastolic 80–89 mmHg.";
        guidance = "One reading is not a diagnosis. Repeated elevated readings should be discussed with a healthcare professional.";
        whenToSeekCare = "Discuss repeated elevated readings with a healthcare professional; seek urgent help for serious symptoms.";
      } else if (systolic >= 120 && systolic <= 129 && diastolic < 80) {
        rangeStatus = "outside";
        interpretation = "This reading falls in the AHA adult elevated comparison range.";
        rangeAssessment = "Above the AHA optimal adult category.";
        referenceRange = "AHA adult table: systolic 120–129 mmHg and diastolic below 80 mmHg.";
        guidance = "Use correct measurement technique and discuss repeated readings with a healthcare professional.";
        whenToSeekCare = "Discuss repeated elevated readings with a healthcare professional; seek urgent help for serious symptoms.";
      } else if (systolic < 90 || diastolic < 60) {
        rangeStatus = "outside";
        interpretation = "This reading is below the general adult comparison range.";
        rangeAssessment = "Below the typical adult reference described by MedlinePlus.";
        referenceRange = "MedlinePlus describes typical adult resting blood pressure as higher than 90/60 and lower than 120/80 mmHg.";
        guidance = "A low reading matters in context. Seek medical advice if it is repeated or accompanied by dizziness, fainting, weakness or other concerning symptoms.";
        whenToSeekCare = "Seek medical advice for repeated low readings or symptoms such as fainting, dizziness or weakness.";
        source = HEALTH_SOURCES.bloodPressureMeasurement;
      } else {
        rangeStatus = "within";
        interpretation = "This reading is below the AHA adult elevated threshold.";
        rangeAssessment = "Within the AHA optimal adult category and typical adult resting comparison.";
        referenceRange = "AHA adult table: systolic below 120 mmHg and diastolic below 80 mmHg.";
        guidance = "This comparison is not a diagnosis or a complete assessment of health.";
        whenToSeekCare = "Discuss repeated unusual readings or concerning symptoms with a healthcare professional.";
      }
    }
  } else {
    const value = parseField(body.value);
    if (!Number.isFinite(value)) return { error: "Enter a valid numeric reading." };

    switch (body.type) {
      case "bloodSugar": {
        const unit = body.unit;
        if (!["mg/dL", "mmol/L"].includes(unit) || !isBetween(value, unit === "mg/dL" ? 1 : 0.1, unit === "mg/dL" ? 2000 : 111)) {
          return { error: "Enter a supported blood sugar value and choose mg/dL or mmol/L." };
        }
        if (!["fasting", "beforeMeal", "afterMeal", "random"].includes(body.context)) {
          return { error: "Choose fasting, before meal, after meal or random context." };
        }
        context = body.context;
        reading = { value, unit, context };
        chartValue = unit === "mmol/L" ? value * 18 : value;
        valueText = `${value} ${unit} (${context.replace(/([A-Z])/g, " $1").toLowerCase()})`;
        source = HEALTH_SOURCES.glucose;
        referenceRange = "No general target is applied to home-meter readings.";
        rangeAssessment = "Not assessed against a general range; use your clinician-provided target for this context.";
        interpretation = "Use your personal target; no general classification is applied.";
        explanation = "Home glucose targets depend on the person, treatment plan and timing around food. Diagnostic cutoffs come from clinical laboratory tests and should not be applied directly to a single home-meter reading.";
        guidance = "Use the target provided by your healthcare team. If readings are repeatedly outside your personal target or you feel unwell, seek medical advice.";
        limitation = "Meter readings can differ from laboratory results. Fasting, before-meal, after-meal and random readings must remain separate.";
        whenToSeekCare = "Seek medical advice for repeated readings outside your personal target or if you feel unwell; serious symptoms need urgent attention.";
        break;
      }
      case "heartRate": {
        if (!isWholeNumber(value) || !isBetween(value, 1, 300)) return { error: "Heart rate must be a whole number from 1 to 300 BPM." };
        if (!["resting", "afterActivity"].includes(body.context)) return { error: "Choose resting or after activity context." };
        context = body.context;
        reading = { value, unit: "BPM", context };
        chartValue = value;
        valueText = `${value} BPM (${context === "resting" ? "resting" : "after activity"})`;
        source = HEALTH_SOURCES.heartRate;
        explanation = "Heart rate is the number of heartbeats per minute. Resting rate should be measured after at least 10 minutes of rest.";
        limitation = "Age, activity, medicines and other circumstances affect heart rate. The reference below is not a diagnosis.";
        if (!age || age < 10 || context !== "resting") {
          rangeAssessment = context !== "resting"
            ? "Resting range is not applied after activity."
            : "Resting range is unavailable without an age of at least 10 years.";
          guidance = context !== "resting"
            ? "The resting comparison is not applied after activity; rate depends on activity and recovery."
            : "An age-specific resting comparison is unavailable without an age of at least 10 years.";
        } else {
          rangeStatus = value >= 60 && value <= 100 ? "within" : "outside";
          referenceRange = "For people age 10 and older, including adults, MedlinePlus gives a resting pulse reference of 60–100 BPM.";
          rangeAssessment = value >= 60 && value <= 100
            ? "Within the cited resting reference range."
            : "Outside the cited resting reference range.";
          interpretation = rangeAssessment;
          guidance = "A single result can vary. Discuss repeated unusual readings or concerning symptoms with a healthcare professional.";
        }
        whenToSeekCare = "Seek professional advice for repeated unusual readings or concerning symptoms; serious symptoms need urgent attention.";
        break;
      }
      case "spo2": {
        if (!isBetween(value, 1, 100)) return { error: "SpO2 must be a number from 1 to 100 percent." };
        reading = { value, unit: "%" };
        chartValue = value;
        valueText = `${value}%`;
        source = HEALTH_SOURCES.oxygen;
        additionalSources = [HEALTH_SOURCES.oxygenRange];
        referenceRange = "MedlinePlus describes 95–100% as a normal oxygen saturation range for many people. Personal targets may differ, including with lung disease or at higher elevation.";
        explanation = "A pulse oximeter estimates the oxygen saturation of your blood. The number can be affected by your health, surroundings, device and measurement conditions.";
        limitation = "Home pulse-oximeter readings may be 2–4 percentage points above or below the actual level. Accuracy can also be affected by skin pigmentation, circulation, cold skin, movement and nail products.";
        if (value >= 95) {
          rangeStatus = "within";
          rangeAssessment = "Within the general 95–100% range described by MedlinePlus; this does not rule out a health problem.";
          interpretation = "Within the general reference range.";
          guidance = "Measure while still and follow your device instructions. Compare with your personal target and pay attention to symptoms.";
          whenToSeekCare = "Contact a healthcare professional if you are concerned or symptoms are serious or worsening. Serious breathing difficulty or other severe symptoms need urgent help even if this number is reassuring.";
        } else if (value <= 88) {
          rangeStatus = "urgent";
          rangeAssessment = "At or below the MedlinePlus level for immediate medical attention.";
          interpretation = "Immediate medical attention is advised.";
          guidance = "Do not delay care to repeat the measurement if you feel seriously unwell.";
          whenToSeekCare = "MedlinePlus advises seeking immediate medical attention at 88% or lower. Serious symptoms require urgent help at any reading.";
        } else if (value <= 92) {
          rangeStatus = "outside";
          rangeAssessment = "At or below the MedlinePlus level for contacting a healthcare provider.";
          interpretation = "Below the general reference range; contact a healthcare provider.";
          guidance = "If you feel stable, recheck once according to your device instructions, but do not delay contacting a provider.";
          whenToSeekCare = "MedlinePlus advises contacting a healthcare provider at 92% or lower. Serious breathing difficulty or other severe symptoms require urgent help now.";
        } else {
          rangeStatus = "outside";
          rangeAssessment = "Below the general 95–100% range; some people have lower personal targets, such as with lung disease or at higher elevation.";
          interpretation = "Below the general reference range.";
          guidance = "Rest, check that the sensor is positioned correctly, and repeat once. Compare with your personal target and watch symptoms.";
          whenToSeekCare = "Contact a healthcare professional if readings remain below your personal target or you are concerned. Serious or worsening symptoms need urgent help regardless of the number.";
        }
        break;
      }
      case "temperature": {
        if (!["°C", "°F"].includes(body.unit)) return { error: "Choose Celsius or Fahrenheit." };
        const celsius = body.unit === "°F" ? (value - 32) * 5 / 9 : value;
        if (!isBetween(celsius, 20, 50)) return { error: "Temperature is outside the supported measurement range." };
        if (!["oral", "ear", "armpit", "forehead", "rectal"].includes(body.site)) return { error: "Choose the temperature measurement site." };
        if (!["resting", "afterActivity"].includes(body.context)) return { error: "Choose resting or after activity context." };
        context = body.site;
        reading = { value, unit: body.unit, celsius: Number(celsius.toFixed(2)), site: body.site, activityContext: body.context };
        chartValue = celsius;
        valueText = `${value} ${body.unit} (${body.site}, ${body.context === "resting" ? "resting" : "after activity"})`;
        source = HEALTH_SOURCES.temperatureMeasurement;
        explanation = "Temperature varies by person, age, time of day and measurement site. Fahrenheit and Celsius values are converted for comparison.";
        limitation = "Different measurement sites do not have a reliably interchangeable fixed offset. This comparison is only a broad adult oral-at-rest reference and not a diagnosis.";
        if (!age || age < 18 || body.site !== "oral" || body.context !== "resting") {
          rangeAssessment = "Adult oral-at-rest reference is not applied for this age, site or activity context.";
          guidance = "The general adult oral-at-rest reference is not applied because age, measurement site or activity context does not match that reference.";
        } else {
          rangeStatus = celsius >= 36.5 && celsius <= 37.3 ? "within" : "outside";
          referenceRange = "MedlinePlus gives a general adult resting range of 36.5–37.3 °C (97.7–99.1 °F); individual temperatures vary.";
          rangeAssessment = celsius >= 36.5 && celsius <= 37.3
            ? "Within the cited general adult resting reference range."
            : "Outside the cited general adult resting reference range.";
          interpretation = rangeAssessment;
          guidance = "Consider symptoms and how the measurement was taken. Seek medical advice for concerning symptoms or readings.";
          source = HEALTH_SOURCES.temperature;
        }
        whenToSeekCare = "Seek professional advice for persistent unusual readings or concerning symptoms; serious symptoms need urgent attention.";
        break;
      }
      case "respiratoryRate": {
        if (!isWholeNumber(value) || !isBetween(value, 1, 100)) return { error: "Respiratory rate must be a whole number from 1 to 100 breaths per minute." };
        if (!["resting", "afterActivity"].includes(body.context)) return { error: "Choose resting or after activity context." };
        context = body.context;
        reading = { value, unit: "breaths/min", context };
        chartValue = value;
        valueText = `${value} breaths/min (${context === "resting" ? "resting" : "after activity"})`;
        source = HEALTH_SOURCES.respiratoryRate;
        explanation = "Respiratory rate counts breaths per minute. Exercise and other circumstances can change it.";
        limitation = "The cited range applies to average healthy adults at rest and is not suitable for children or individual diagnosis.";
        if (!age || age < 18 || context !== "resting") {
          rangeAssessment = context !== "resting"
            ? "Adult resting range is not applied after activity."
            : "Adult resting range is unavailable without adult age context.";
          guidance = context !== "resting"
            ? "The resting comparison is not applied after activity."
            : "An adult comparison is unavailable without adult age context.";
        } else {
          rangeStatus = value >= 12 && value <= 18 ? "within" : "outside";
          referenceRange = "MedlinePlus gives 12–18 breaths per minute for the average healthy adult at rest.";
          rangeAssessment = value >= 12 && value <= 18
            ? "Within the cited adult resting reference range."
            : "Outside the cited adult resting reference range.";
          interpretation = rangeAssessment;
          guidance = "Seek medical help for breathing difficulty or other serious symptoms regardless of the number.";
        }
        whenToSeekCare = "Breathing difficulty or other serious symptoms require medical attention regardless of the number.";
        break;
      }
      default:
        return { error: "Choose a supported vital measurement." };
    }
  }

  return {
    result: {
      type: body.type,
      reading,
      recordedAt: new Date(body.recordedAt).toISOString(),
      ageAtReading: age || null,
      context,
      valueText,
      chartValue,
      referenceRange,
      interpretation,
      rangeAssessment,
      rangeStatus,
      explanation,
      guidance,
      whenToSeekCare,
      limitation,
      source,
      additionalSources,
    },
  };
}


// ---------------------------------------------------------------------------
// POST /api/auth/register
// ---------------------------------------------------------------------------

app.post("/api/auth/register", async (request, response) => {

  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  // Extract and normalise fields.
  // fullName  – display name, trimmed but not lowercased.
  // identifier – email or mobile; email normalised to lowercase.
  // confirmPassword – validated then discarded, never stored.
  // role – only "patient" accepted in this phase.

  const fullName        = typeof request.body.fullName        === "string" ? request.body.fullName.trim()        : null;
  const rawIdentifier   = typeof request.body.identifier      === "string" ? request.body.identifier.trim()      : null;
  const password        = typeof request.body.password        === "string" ? request.body.password               : null;
  const confirmPassword = typeof request.body.confirmPassword === "string" ? request.body.confirmPassword        : null;
  const role            = typeof request.body.role            === "string" ? request.body.role.trim()            : null;

  if (!fullName) {
    return response.status(400).json({ error: "fullName is required." });
  }

  if (!rawIdentifier) {
    return response.status(400).json({ error: "identifier is required." });
  }

  const isEmail  = EMAIL_RE.test(rawIdentifier.toLowerCase());
  const isMobile = !isEmail && MOBILE_RE.test(rawIdentifier);

  if (!isEmail && !isMobile) {
    return response.status(400).json({
      error: "identifier must be a valid email address or a phone number (7–15 digits, optional leading +).",
    });
  }

  const email  = isEmail  ? rawIdentifier.toLowerCase() : null;
  const mobile = isMobile ? rawIdentifier               : null;

  if (role !== "patient") {
    return response.status(400).json({ error: 'role must be "patient".' });
  }

  if (!password) {
    return response.status(400).json({ error: "password is required." });
  }
  if (password.length < 8) {
    return response.status(400).json({ error: "password must be at least 8 characters." });
  }
  if (Buffer.byteLength(password, "utf8") > BCRYPT_MAX_BYTES) {
    return response.status(400).json({ error: "password must not exceed 72 bytes." });
  }

  if (!confirmPassword) {
    return response.status(400).json({ error: "confirmPassword is required." });
  }
  if (password !== confirmPassword) {
    return response.status(400).json({ error: "password and confirmPassword do not match." });
  }

  // Duplicate checks before hashing to avoid bcrypt work on requests that fail.
  if (isEmail) {
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return response.status(409).json({ error: "An account with that email already exists." });
    }
  }
  if (isMobile) {
    const existing = db.prepare("SELECT id FROM users WHERE mobile = ?").get(mobile);
    if (existing) {
      return response.status(409).json({ error: "An account with that mobile number already exists." });
    }
  }

  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const insert = db.prepare(`
      INSERT INTO users (name, email, mobile, password_hash)
      VALUES (@fullName, @email, @mobile, @passwordHash)
    `);

    const result = insert.run({ fullName, email, mobile, passwordHash });

    return response.status(201).json({
      message: "Account created successfully.",
      user: {
        id:     result.lastInsertRowid,
        name:   fullName,
        email,
        mobile,
      },
    });

  } catch (err) {
    // Race-condition uniqueness violation.
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE" ||
       (err.code === "SQLITE_CONSTRAINT" && err.message.includes("UNIQUE"))) {
      const field = isEmail ? "email" : "mobile number";
      return response.status(409).json({ error: `An account with that ${field} already exists.` });
    }
    console.error("Registration error:", err);
    return response.status(500).json({ error: "An unexpected error occurred during registration." });
  }
});

// ---------------------------------------------------------------------------
// POST /api/auth/login
// ---------------------------------------------------------------------------

app.post("/api/auth/login", async (request, response) => {

  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  const rawIdentifier = typeof request.body.identifier === "string" ? request.body.identifier.trim() : null;
  const password      = typeof request.body.password   === "string" ? request.body.password          : null;

  if (!rawIdentifier) {
    return response.status(400).json({ error: "identifier is required." });
  }
  if (!password) {
    return response.status(400).json({ error: "password is required." });
  }

  // Detect identifier type using the same logic as registration.
  const isEmail  = EMAIL_RE.test(rawIdentifier.toLowerCase());
  const isMobile = !isEmail && MOBILE_RE.test(rawIdentifier);

  if (!isEmail && !isMobile) {
    // Intentionally vague: do not confirm whether the identifier format is
    // wrong or simply unregistered.
    return response.status(401).json({ error: "Invalid credentials." });
  }

  // Look up by the appropriate column.
  const identifier = isEmail ? rawIdentifier.toLowerCase() : rawIdentifier;
  const column     = isEmail ? "email" : "mobile";

  let user;
  try {
    user = db.prepare(
      `SELECT id, name, email, mobile, password_hash FROM users WHERE ${column} = ?`
    ).get(identifier);
  } catch (err) {
    console.error("Login DB error:", err);
    return response.status(500).json({ error: "An unexpected error occurred." });
  }

  // Constant-time guard: when no user is found we still run bcrypt.compare
  // against a dummy hash so the response time does not leak whether the
  // identifier is registered.
  // The hash below is a real bcrypt output (cost 12, 60 chars) that will never
  // match any real password; it exists solely to keep compare() busy for the
  // same ~300 ms as a genuine verification.
  const DUMMY_HASH = "$2b$12$rHIy11s8m4fgntW2yGsbjOIH9xrAWpb1RCdtodBT9t5JE0YpLbc5u";
  const hashToCompare = user ? user.password_hash : DUMMY_HASH;

  let passwordMatch;
  try {
    passwordMatch = await bcrypt.compare(password, hashToCompare);
  } catch (err) {
    console.error("bcrypt error:", err);
    return response.status(500).json({ error: "An unexpected error occurred." });
  }

  if (!user || !passwordMatch) {
    return response.status(401).json({ error: "Invalid credentials." });
  }

  // Session fixation protection: regenerate the session before writing to it.
  // This creates a new session ID and discards the old unauthenticated session.
  request.session.regenerate((err) => {
    if (err) {
      console.error("Session regeneration error:", err);
      return response.status(500).json({ error: "An unexpected error occurred." });
    }

    // Store only the user ID in the session. All other user data is fetched
    // from the database when needed (e.g. in GET /api/auth/me).
    request.session.userId = user.id;

    request.session.save((saveErr) => {
      if (saveErr) {
        console.error("Session save error:", saveErr);
        return response.status(500).json({ error: "An unexpected error occurred." });
      }

      return response.status(200).json({
        message: "Signed in successfully.",
        user: {
          id:     user.id,
          name:   user.name,
          email:  user.email,
          mobile: user.mobile,
        },
      });
    });
  });
});

// ---------------------------------------------------------------------------
// POST /api/auth/logout
// ---------------------------------------------------------------------------

app.post("/api/auth/logout", (request, response) => {

  if (!request.session || !request.session.userId) {
    // Already logged out — treat as success (idempotent).
    return response.status(200).json({ message: "Signed out." });
  }

  request.session.destroy((err) => {
    if (err) {
      console.error("Session destroy error:", err);
      return response.status(500).json({ error: "An unexpected error occurred during sign-out." });
    }
    // Clear the cookie from the browser even if the client doesn't send one.
    response.clearCookie("connect.sid");
    return response.status(200).json({ message: "Signed out." });
  });
});

// ---------------------------------------------------------------------------
// GET /api/auth/me
// ---------------------------------------------------------------------------

app.get("/api/auth/me", requireAuth, (request, response) => {

  let user;
  try {
    user = db.prepare(
      "SELECT id, name, email, mobile, created_at FROM users WHERE id = ?"
    ).get(request.session.userId);
  } catch (err) {
    console.error("GET /api/auth/me DB error:", err);
    return response.status(500).json({ error: "An unexpected error occurred." });
  }

  if (!user) {
    // User record was deleted after the session was created.
    request.session.destroy(() => {});
    return response.status(401).json({ error: "Authentication required." });
  }

  return response.status(200).json({ user });
});

app.patch("/api/auth/profile", requireAuth, (request, response) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  const name = typeof request.body.fullName === "string" ? request.body.fullName.trim() : "";
  if (!name || name.length > 100) {
    return response.status(400).json({ error: "Full name must be between 1 and 100 characters." });
  }

  try {
    const updated = db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, request.session.userId);
    if (updated.changes !== 1) {
      request.session.destroy(() => {});
      return response.status(401).json({ error: "Authentication required." });
    }

    const user = db.prepare(
      "SELECT id, name, email, mobile, created_at FROM users WHERE id = ?"
    ).get(request.session.userId);
    return response.status(200).json({ message: "Profile updated successfully.", user });
  } catch (err) {
    console.error("Profile update error:", err);
    return response.status(500).json({ error: "An unexpected error occurred while updating the profile." });
  }
});

// ---------------------------------------------------------------------------
// POST /api/wellness-check  (public – no requireAuth)
// ---------------------------------------------------------------------------

app.post("/api/wellness-check", (request, response) => {

  const validation = validateWellnessValues(request.body);
  if (validation.error) {
    return response.status(400).json({ error: validation.error });
  }

  const results = createWellnessResults(validation.values);

  return response.json({
    insights: results.map((result) => result.insight),
    disclaimer: "HealthSphere provides general wellness education only. It does not diagnose conditions or replace medical advice.",
  });
});

// ---------------------------------------------------------------------------
// POST /api/health-analysis (public, stateless – no health data is stored)
// ---------------------------------------------------------------------------

app.post("/api/health-analysis", (request, response) => {
  const validation = validateWellnessValues(request.body);
  if (validation.error) {
    return response.status(400).json({ error: validation.error });
  }

  const heightValue = parseField(request.body.heightValue);
  const weightValue = parseField(request.body.weightValue);
  const { heightUnit, weightUnit } = request.body;

  if (!Number.isFinite(heightValue)) {
    return response.status(400).json({ error: "heightValue is required." });
  }
  if (!["cm", "in"].includes(heightUnit)) {
    return response.status(400).json({ error: "heightUnit must be cm or in." });
  }
  if (!Number.isFinite(weightValue)) {
    return response.status(400).json({ error: "weightValue is required." });
  }
  if (!["kg", "lb"].includes(weightUnit)) {
    return response.status(400).json({ error: "weightUnit must be kg or lb." });
  }

  const heightCm = heightUnit === "in" ? heightValue * 2.54 : heightValue;
  const weightKg = weightUnit === "lb" ? weightValue * 0.45359237 : weightValue;
  if (!isBetween(heightCm, 50, 300)) {
    return response.status(400).json({ error: "Height must convert to a value between 50 and 300 cm." });
  }
  if (!isBetween(weightKg, 10, 1000)) {
    return response.status(400).json({ error: "Weight must convert to a value between 10 and 1000 kg." });
  }

  const wellnessResults = createWellnessResults(validation.values);
  const results = [
    createBmiResult({ age: validation.values.age, heightCm, weightKg }),
    ...wellnessResults.map(({ insight, ...result }) => result),
  ];

  return response.json({
    results,
    disclaimer: "HealthSphere provides general wellness education, not a diagnosis or substitute for medical advice. This analysis is not saved.",
  });
});

// ---------------------------------------------------------------------------
// POST /api/tools/bmi (public, stateless)
// ---------------------------------------------------------------------------

app.post("/api/tools/bmi", (request, response) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  const age = parseField(request.body.age);
  const heightValue = parseField(request.body.heightValue);
  const weightValue = parseField(request.body.weightValue);
  const heightUnit = request.body.heightUnit;
  const weightUnit = request.body.weightUnit;

  if (!Number.isFinite(age) || !isWholeNumber(age) || !isBetween(age, 13, 120)) {
    return response.status(400).json({ error: "Age must be a whole number between 13 and 120." });
  }
  if (!Number.isFinite(heightValue) || !["cm", "in"].includes(heightUnit)) {
    return response.status(400).json({ error: "Enter a valid height and choose cm or in." });
  }
  if (!Number.isFinite(weightValue) || !["kg", "lb"].includes(weightUnit)) {
    return response.status(400).json({ error: "Enter a valid weight and choose kg or lb." });
  }

  const heightCm = heightUnit === "in" ? heightValue * 2.54 : heightValue;
  const weightKg = weightUnit === "lb" ? weightValue * 0.45359237 : weightValue;
  if (!isBetween(heightCm, 50, 300) || !isBetween(weightKg, 10, 1000)) {
    return response.status(400).json({ error: "Height or weight is outside the supported range." });
  }

  return response.json({
    result: createBmiResult({ age, heightCm, weightKg }),
    disclaimer: "BMI is a general screening measure, not a diagnosis.",
  });
});

// ---------------------------------------------------------------------------
// POST /api/tools/hydration (public, stateless)
// ---------------------------------------------------------------------------

app.post("/api/tools/hydration", (request, response) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  const weightValue = parseField(request.body.weightValue);
  const weightUnit = request.body.weightUnit;
  if (!Number.isFinite(weightValue) || !["kg", "lb"].includes(weightUnit)) {
    return response.status(400).json({ error: "Enter a valid weight and choose kg or lb." });
  }

  const weightKg = weightUnit === "lb" ? weightValue * 0.45359237 : weightValue;
  if (!isBetween(weightKg, 10, 300)) {
    return response.status(400).json({ error: "Weight must convert to a value between 10 and 300 kg." });
  }

  const estimatedLitres = weightKg * 0.035;
  const boundedLitres = Math.min(4.5, Math.max(1.5, estimatedLitres));

  return response.json({
    estimatedLitres: Number(boundedLitres.toFixed(2)),
    estimatedMillilitres: Math.round(boundedLitres * 1000),
    method: "A simple general estimate of 35 mL per kg of body weight.",
    explanation: "This estimate is not an individual prescription. Needs vary with activity, climate, diet, pregnancy or breastfeeding, medicines and health circumstances.",
    limitation: "Do not use this figure to encourage excessive drinking. Follow clinician guidance if fluids need to be limited.",
    source: HEALTH_SOURCES.hydration,
  });
});

// ---------------------------------------------------------------------------
// POST /api/tools/sleep-schedule (public, stateless)
// ---------------------------------------------------------------------------

app.post("/api/tools/sleep-schedule", (request, response) => {
  if (!request.body || typeof request.body !== "object" || Array.isArray(request.body)) {
    return response.status(400).json({ error: "Request body must be a JSON object." });
  }

  const wakeTime = typeof request.body.wakeTime === "string" ? request.body.wakeTime.trim() : "";
  const targetDuration = parseField(request.body.targetDuration);
  const wakeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(wakeTime);
  if (!wakeMatch) {
    return response.status(400).json({ error: "Wake time must use 24-hour HH:MM format." });
  }
  if (!isBetween(targetDuration, 4, 12) || targetDuration * 2 % 1 !== 0) {
    return response.status(400).json({ error: "Target sleep duration must be 4–12 hours in 30-minute increments." });
  }

  const wakeMinutes = Number(wakeMatch[1]) * 60 + Number(wakeMatch[2]);
  const bedtimeMinutes = (wakeMinutes - targetDuration * 60 + 24 * 60) % (24 * 60);
  const formatTime = (minutes) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  };

  return response.json({
    wakeTime: formatTime(wakeMinutes),
    targetDuration,
    bedtime: formatTime(bedtimeMinutes),
    message: "Keeping wake time and sleep duration consistent may support a regular sleep routine.",
    tips: [
      "Keep a regular bedtime and wake time.",
      "Reduce bright screens before bed.",
      "Choose a calm, quiet and comfortable sleep environment.",
    ],
    source: HEALTH_SOURCES.sleep,
  });
});

// ---------------------------------------------------------------------------
// POST /api/vitals-analysis (public, stateless; readings are never stored)
// ---------------------------------------------------------------------------

app.post("/api/vitals-analysis", (request, response) => {
  const validation = validateVitalsPayload(request.body);
  if (validation.error) {
    return response.status(400).json({ error: validation.error });
  }

  return response.json({
    result: validation.result,
    disclaimer: "For general education only. This single reading is not a diagnosis and is not saved by HealthSphere.",
  });
});

// ---------------------------------------------------------------------------
// Error-handling middleware
// ---------------------------------------------------------------------------

/**
 * Four-argument Express error handler.  Catches:
 *   - Malformed JSON bodies (entity.parse.failed from express.json())
 *   - Any error passed to next(err) by a route or middleware
 *
 * Returns generic JSON so internal details are never exposed to clients.
 */
// eslint-disable-next-line no-unused-vars
app.use((err, request, response, next) => {
  if (err.status === 400 && err.type === "entity.parse.failed") {
    return response.status(400).json({ error: "Request body must be valid JSON." });
  }
  console.error(err);
  return response.status(500).json({ error: "An unexpected error occurred." });
});

  return app;

} // end createApp

// ---------------------------------------------------------------------------
// Module export — used by tests
// ---------------------------------------------------------------------------

module.exports = { createApp };

// ---------------------------------------------------------------------------
// Entrypoint — only runs when invoked directly (npm start / node server.js)
// ---------------------------------------------------------------------------
//
// Guards the startup side-effects (dotenv, SESSION_SECRET check, listen) so
// that require('./server') in tests does not start a server or open a file DB.

if (require.main === module) {
  // Load environment variables from .env before anything reads process.env.
  // In production, variables are injected by the platform; dotenv is a no-op.
  require("dotenv").config();

  const dbModule = require("./db/database");

  // SESSION_SECRET must be set in the environment (.env in development,
  // a secrets manager or platform env var in production).
  // The server refuses to start without it so the mistake is caught early
  // rather than silently falling back to an insecure default.
  const SESSION_SECRET = process.env.SESSION_SECRET;
  if (!SESSION_SECRET) {
    console.error(
      "ERROR: SESSION_SECRET environment variable is not set.\n" +
      "Copy .env.example to .env, fill in SESSION_SECRET, then restart."
    );
    process.exit(1);
  }

  const port = process.env.PORT || 3000;
  const app  = createApp(dbModule, SESSION_SECRET);

  app.listen(port, () => {
    console.log(`HealthSphere is running at http://localhost:${port}`);
  });
}
