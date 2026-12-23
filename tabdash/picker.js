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
  $("#customField").hidden = !["news", "status"].includes(type);
  // Links are edited on a copy, which replaces the widget's lists on save.
  form.sections = type === "links" ? structuredClone([{ name: null, items: w?.items || [] }, ...(w?.groups || [])]) : null;
  $("#widgetDialog").classList.toggle("wide", type === "links");
  drawLinks();
  $("#customLabel").textContent = { news: "Add your own feed", status: "Add your own service" }[type] || "";
  $("#customName").value = $("#customUrl").value = "";
  $("#widgetDialog").showModal();
}

function move(list, from, to) {
  if (to < 0 || to >= list.length) return;
  list.splice(to, 0, ...list.splice(from, 1));
  drawLinks();
}

function drawLinks() {
  const sections = form.sections;
  const button = (textContent, label, onclick, disabled = false) => {
    const b = el("button", { type: "button", className: "small", textContent, title: label, onclick, disabled });
    b.setAttribute("aria-label", label);
    return b;
  };
  const field = (object, key, placeholder) => {
    const input = el("input", { value: object[key] || "", placeholder });
    input.setAttribute("aria-label", placeholder);
    input.oninput = () => { object[key] = input.value; };
    return input;
  };
  const blocks = (sections || []).map((section, s) => {
    const items = (section.items ||= []);
    const head = s === 0 ? [el("strong", { textContent: "Not in a sublist" })] : [
      field(section, "name", "Sublist name"),
      button("↑", "Move sublist up", () => move(sections, s, s - 1), s === 1),
      button("↓", "Move sublist down", () => move(sections, s, s + 1), s === sections.length - 1),
      button("Delete", "Delete sublist and its links", () => {
        if (items.length && !confirm(`Delete "${section.name}" and its ${items.length} links?`)) return;
        sections.splice(s, 1);
        drawLinks();
      })
    ];
    const rows = items.map((item, i) => {
      const to = el("select", { title: "Move to sublist" }, ...sections.map((g, n) =>
        new Option(n === 0 ? "No sublist" : g.name || "New sublist", n)));
      to.setAttribute("aria-label", "Move to sublist");
      to.value = s;
      to.onchange = () => { sections[to.value].items.push(...items.splice(i, 1)); drawLinks(); };
      return el("div", { className: "link-row" }, field(item, "name", "Name"), field(item, "url", "URL or domain"), to,
        button("↑", "Move up", () => move(items, i, i - 1), i === 0),
        button("↓", "Move down", () => move(items, i, i + 1), i === items.length - 1),
        button("×", "Remove link", () => { items.splice(i, 1); drawLinks(); }));
    });
    const add = button("+ Add link", "Add a link here", () => {
      items.push({ name: "", url: "" });
      drawLinks();
      $("#linkEditor").children[s].querySelector(".link-row:last-of-type input").focus();
    });
    return el("div", { className: "link-section" }, el("div", { className: "section-head" }, ...head), ...rows, add);
  });
  if (sections) blocks.push(button("+ New sublist", "Add a sublist", () => {
    sections.push({ name: "", items: [] });
    drawLinks();
    $("#linkEditor").children[sections.length - 1].querySelector("input").focus();
  }));
  $("#linkEditor").replaceChildren(...blocks);
}

// Checks the editor's contents and drops rows left completely empty.
function readLinks() {
  const names = new Set();
  return form.sections.map((section, s) => {
    const name = s === 0 ? null : (section.name || "").trim();
    if (s > 0) {
      if (!name) throw new Error("Give every sublist a name.");
      if (names.has(name.toLowerCase())) throw new Error(`There are two sublists called "${name}".`);
      names.add(name.toLowerCase());
    }
    const items = section.items.map((item) => ({ ...item, name: (item.name || "").trim(), url: (item.url || "").trim() }))
      .filter((item) => item.name || item.url);
    for (const item of items) {
      if (!item.name || !item.url) throw new Error("Every link needs a name and a URL.");
      if (toUrl(item.url) === "#") throw new Error(`"${item.url}" is not a web address.`);
    }
    return { ...section, name, items };
  });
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
  if (form.sections) {
    const [loose, ...groups] = readLinks();
    widget.items = loose.items;
    widget.groups = groups;
  }
  const name = $("#customName").value.trim(), url = $("#customUrl").value.trim();
  if (!form.sections && (name || url)) {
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
