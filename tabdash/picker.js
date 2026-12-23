// The "Add widget" list and the settings form of each widget.
const CATALOG = {
  weather: { icon: "⛅", name: "Weather", text: "Forecast for any city" },
  clock: { icon: "🕒", name: "Clock", text: "Time in another city" },
  links: { icon: "🔗", name: "Links", text: "Your sites and sublists" },
  news: { icon: "📰", name: "News", text: "Headlines from your feeds" },
  status: { icon: "📡", name: "Services", text: "See what is online" },
  todo: { icon: "✅", name: "To-do", text: "A simple checklist" },
  calendar: { icon: "📅", name: "Calendar", text: "This month at a glance" },
  notes: { icon: "📝", name: "Notes", text: "Scratchpad that saves itself" }
};
const statuspage = (name, site) => ({ name, url: site + "/api/v2/status.json", kind: "statuspage", link: site });
const PRESETS = {
  news: [
    { name: "BBC", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { name: "Hacker News", url: "https://hnrss.org/frontpage" },
    { name: "The Verge", url: "https://www.theverge.com/rss/index.xml" },
    { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index" }
  ],
  status: [
    statuspage("GitHub", "https://www.githubstatus.com"),
    statuspage("Cloudflare", "https://www.cloudflarestatus.com"),
    statuspage("Discord", "https://discordstatus.com"),
    statuspage("Reddit", "https://www.redditstatus.com")
  ]
};

let form; // { type, index, place, choices }

function openPicker() {
  $("#catalog").replaceChildren(...Object.entries(CATALOG).map(([type, c]) => {
    const button = el("button", { type: "button", className: "tile" },
      el("span", { className: "emoji", textContent: c.icon }), el("strong", { textContent: c.name }),
      el("small", { className: "muted", textContent: c.text }));
    button.onclick = () => { $("#picker").close(); openWidget(type); };
    return button;
  }));
  $("#picker").showModal();
}

// Without an index this adds a widget; with one it edits that widget.
function openWidget(type, index) {
  const w = index === undefined ? null : config.widgets[index];
  const listName = type === "news" ? "feeds" : "items";
  const current = w?.[listName] || [];
  const extra = current.filter((item) => !(PRESETS[type] || []).some((p) => p.url === item.url));
  const choices = PRESETS[type] ? [...PRESETS[type], ...extra].map((item) => ({
    item: current.find((c) => c.url === item.url) || item,
    checked: current.some((c) => c.url === item.url)
  })) : [];
  form = { type, index, place: null, choices };

  $("#widgetHeading").textContent = (w ? "Edit " : "Add ") + CATALOG[type].name.toLowerCase();
  $("#widgetSave").textContent = w ? "Save" : "Add widget";
  $("#widgetError").textContent = "";
  $("#widgetTitle").value = w?.title || "";

  const usesCity = type === "weather" || type === "clock";
  $("#cityField").hidden = !usesCity;
  $("#city").value = "";
  $("#places").replaceChildren();
  $("#cityHint").textContent = w && usesCity ? "Leave empty to keep the current place."
    : type === "clock" ? "Leave empty for your local time." : "";

  $("#choices").replaceChildren(...choices.map((c) => {
    const box = el("input", { type: "checkbox", checked: c.checked });
    box.onchange = () => { c.checked = box.checked; };
    return el("label", { className: "chip" }, box, c.item.name);
  }));
  $("#customField").hidden = !["news", "status", "links"].includes(type);
  $("#customLabel").textContent = { news: "Add your own feed", status: "Add your own service", links: "Add a link" }[type] || "";
  $("#customName").value = $("#customUrl").value = "";
  $("#widgetDialog").showModal();
}

async function searchCity() {
  const name = $("#city").value.trim();
  if (!name) return;
  form.place = null;
  $("#widgetError").textContent = "";
  $("#places").textContent = "Searching...";
  try {
    const q = new URLSearchParams({ name, count: 6, language: "en", format: "json" });
    const { results = [] } = await (await get("https://geocoding-api.open-meteo.com/v1/search?" + q)).json();
    $("#places").replaceChildren(...results.map((place) => {
      const button = el("button", { type: "button", className: "chip",
        textContent: [place.name, place.admin1, place.country].filter(Boolean).join(", ") });
      button.onclick = () => pick(place, button);
      return button;
    }));
    if (!results.length) $("#places").textContent = "No city found with that name.";
    else pick(results[0], $("#places").firstChild);
  } catch { $("#places").textContent = "City search is unavailable. Check your connection."; }
}

function pick(place, button) {
  form.place = place;
  for (const b of $("#places").children) b.setAttribute("aria-pressed", b === button);
}

async function saveWidget() {
  const { type, index, place, choices } = form;
  const next = structuredClone(config);
  ensureLayout(next.widgets);
  const old = index === undefined ? null : next.widgets[index];
  const cityTyped = !$("#cityField").hidden && $("#city").value.trim();
  if (cityTyped && !place) { await searchCity(); throw new Error("Choose a city from the list, then save."); }
  if (type === "weather" && !old && !place) throw new Error("Type a city and press Search.");

  const widget = old || { type, x: 0, y: Math.max(0, ...next.widgets.map((w) => w.y + w.h)),
    w: type === "clock" ? 3 : 4, h: HEIGHTS[type] };
  // A new city renames the widget unless you typed your own title.
  let title = $("#widgetTitle").value.trim();
  if (place && (!title || title === old?.title)) title = place.name;
  const base = title || CATALOG[type].name;
  title = base;
  for (let n = 2; next.widgets.some((w) => w !== widget && w.type === type && w.title === title); n++) title = `${base} ${n}`;

  // Notes and to-dos are stored by title, so move them when it changes.
  if (old && old.title !== title && (type === "notes" || type === "todo")) {
    const from = `${type}:${old.title}`;
    const saved = (await store.get(from))[from];
    if (saved !== undefined) await store.set({ [`${type}:${title}`]: saved });
  }
  widget.title = title;

  if (place && type === "weather") Object.assign(widget, { latitude: place.latitude, longitude: place.longitude });
  if (type === "clock") widget.timeZone = place ? place.timezone : old?.timeZone || "";

  const listName = type === "news" ? "feeds" : "items";
  if (PRESETS[type]) widget[listName] = choices.filter((c) => c.checked).map((c) => c.item);
  const name = $("#customName").value.trim(), url = $("#customUrl").value.trim();
  if (name || url) {
    if (!name || !url) throw new Error("Fill in both the name and the URL.");
    if (toUrl(url) === "#") throw new Error("That URL is not a web address.");
    (widget[listName] ||= []).push({ name, url });
  }
  if (!old) next.widgets.push(widget);
  await save(next);
  return old ? "> Widget updated" : "> Widget added at the bottom";
}

$("#addButton").onclick = openPicker;
$("#citySearch").onclick = searchCity;
$("#city").oninput = () => { form.place = null; $("#places").replaceChildren(); };
$("#city").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); searchCity(); } };
$("#widgetForm").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const message = await saveWidget();
    $("#widgetDialog").close();
    toast(message.slice(2));
  } catch (err) { $("#widgetError").textContent = err.message; }
};
for (const button of document.querySelectorAll("[data-close]")) button.onclick = () => button.closest("dialog").close();
