const priceTicks = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
});
export const priceTick = value => priceTicks.format(value);

export function chartDetail(label, text) {
  const details = document.createElement("details");
  details.className = "chart-detail";
  const trigger = document.createElement("summary");
  trigger.textContent = "Details";
  trigger.setAttribute("aria-label", `Details for ${label}`);
  const content = document.createElement("p");
  content.textContent = text;
  details.append(trigger, content);
  return details;
}

export function chartScale(labels, signed = false) {
  const axis = document.createElement("div");
  axis.className = `bar-scale${signed ? " is-signed" : ""}`;
  axis.setAttribute("aria-label", `Horizontal scale: ${labels.join(", ")}`);
  const ticks = document.createElement("div");
  ticks.className = "bar-scale-ticks";
  for (const label of labels) {
    const tick = document.createElement("span");
    tick.textContent = label;
    ticks.append(tick);
  }
  axis.append(ticks);
  return axis;
}
