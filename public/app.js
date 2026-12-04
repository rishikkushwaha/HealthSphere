const form = document.querySelector("#wellness-form");
const result = document.querySelector("#result");
const insightList = document.querySelector("#insight-list");
const disclaimer = document.querySelector("#disclaimer");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(form);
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
    result.hidden = false;
  } catch (error) {
    insightList.replaceChildren();
    disclaimer.textContent = error.message;
    result.hidden = false;
  }
});
