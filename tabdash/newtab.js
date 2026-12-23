const $ = (s) => document.querySelector(s);
const store = browser.storage.local;
let config;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// Remembers which sublists are folded.
function pref(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch { return null; }
}

function tile(item) {
  const href = toUrl(item.url);
  const letter = el("span", { className: "icon", textContent: (item.name || "?")[0].toUpperCase() });
  if (href !== "#") {
    const img = el("img", { alt: "" });
    img.onload = () => letter.replaceChildren(img);
    img.src = new URL("/favicon.ico", href).href;
  }
  return el("a", { href }, letter, el("span", { textContent: item.name }));
}

// Only http(s) links are ever made clickable.
function toUrl(value) {
  try {
    const text = String(value || "").trim();
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : "https://" + text);
    return /^https?:$/.test(url.protocol) ? url.href : "#";
  } catch { return "#"; }
}

async function get(url) {
  const res = await fetch(url, { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res;
}

const widgets = {
  links(w, body) {
    const tiles = (items) => el("div", { className: "links" }, ...(items || []).map(tile));
    body.append(tiles(w.items));
    for (const group of w.groups || []) {
      const key = "closed:" + w.title + "/" + group.name;
      const details = el("details", { open: !pref(key) },
        el("summary", { textContent: `${group.name} [${(group.items || []).length}]` }), tiles(group.items));
      details.ontoggle = () => pref(key, details.open ? "" : "1");
      body.append(details);
    }
  },

  status(w, body) {
    for (const item of w.items || []) {
      const info = el("span", { className: "muted", textContent: "checking" });
      const row = el("a", { className: "row", href: toUrl(item.link || item.url) },
        el("span", { className: "dot" }), el("span", { textContent: item.name }), info);
      body.append(row);
      check(item, row, info);
    }
  },

  async news(w, body, force) {
    body.textContent = "Loading...";
    const results = await Promise.all((w.feeds || []).map((f) => feed(f, force)));
    const items = results.flatMap((r) => r.items).sort((a, b) => b.time - a.time).slice(0, w.limit || 10);
    body.replaceChildren();
    for (const n of items) {
      body.append(el("a", { className: "story", href: toUrl(n.link) },
        el("span", { textContent: n.title }),
        el("small", { className: "muted", textContent: n.source + (n.time ? " · " + ago(n.time) : "") })));
    }
    for (const r of results) if (r.error) body.append(el("div", { className: "muted", textContent: r.error }));
  },

  async weather(w, body) {
    body.textContent = "Loading...";
    try {
      const q = new URLSearchParams({ latitude: w.latitude, longitude: w.longitude, timezone: "auto",
        current: "temperature_2m,wind_speed_10m", daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max", forecast_days: 1 });
      const d = await (await get("https://api.open-meteo.com/v1/forecast?" + q)).json();
      body.replaceChildren(
        el("div", { className: "big", textContent: Math.round(d.current.temperature_2m) + " °C" }),
        el("div", { className: "muted", textContent:
          `${Math.round(d.daily.temperature_2m_min[0])} to ${Math.round(d.daily.temperature_2m_max[0])} °C · rain ${d.daily.precipitation_probability_max[0]}% · wind ${Math.round(d.current.wind_speed_10m)} km/h` }));
    } catch { body.textContent = "Weather unavailable"; }
  },

  notes(w, body) {
    const key = "notes:" + w.title;
    const area = el("textarea", { placeholder: "Write something...", rows: 5 });
    store.get(key).then((s) => { area.value = s[key] || ""; });
    area.oninput = () => store.set({ [key]: area.value });
    body.append(area);
  }
};

async function check(item, row, info) {
  const start = performance.now();
  let state = "down", text = "offline";
  try {
    const res = await fetch(toUrl(item.url), { credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (item.kind === "statuspage") {
      if (!res.ok) throw new Error();
      const { status } = await res.json();
      state = status.indicator === "none" ? "up" : status.indicator === "minor" ? "warn" : "down";
      text = status.description;
    } else {
      // A login page (401/403) still means the service is running.
      state = res.status < 400 || res.status === 401 || res.status === 403 ? "up" : "warn";
      text = state === "up" ? Math.round(performance.now() - start) + " ms" : "HTTP " + res.status;
    }
  } catch { /* stays offline */ }
  row.classList.add(state);
  info.textContent = text;
}

async function feed(f, force) {
  const key = "feed:" + f.url;
  const cached = (await store.get(key))[key];
  if (!force && cached && Date.now() - cached.at < 10 * 60000) return { items: cached.items };
  try {
    const xml = new DOMParser().parseFromString(await (await get(toUrl(f.url))).text(), "text/xml");
    const items = [...xml.querySelectorAll("item, entry")].slice(0, 30).map((n) => {
      const text = (s) => n.querySelector(s)?.textContent.trim() || "";
      const atom = n.querySelector("link[rel=alternate]") || n.querySelector("link");
      return { title: text("title"), link: atom?.getAttribute("href") || text("link"), source: f.name,
        time: Date.parse(text("pubDate") || text("published") || text("updated")) || 0 };
    });
    if (!items.length) throw new Error();
    await store.set({ [key]: { at: Date.now(), items } });
    return { items };
  } catch {
    return { items: cached?.items || [], error: f.name + ": could not load feed" };
  }
}

function ago(time) {
  const min = Math.max(0, Math.round((Date.now() - time) / 60000));
  return min < 60 ? min + " min ago" : min < 1440 ? Math.round(min / 60) + " h ago" : Math.round(min / 1440) + " d ago";
}

function render(force = false) {
  const t = { ...DEFAULTS.theme, ...config.theme };
  for (const k of ["background", "card", "text", "accent"]) document.documentElement.style.setProperty("--" + k, t[k]);
  $("#custom").textContent = t.customCss || "";
  startRain(t.rain);
  const columns = Array.from({ length: Math.min(6, Math.max(1, t.columns | 0)) }, () => el("div", { className: "column" }));
  for (const w of config.widgets) {
    if (!Object.hasOwn(widgets, w.type)) continue;
    const body = el("div", { className: "body" });
    columns[Math.min(columns.length, Math.max(1, w.column | 0 || 1)) - 1]
      .append(el("section", {}, el("h2", { textContent: w.title || w.type }), body));
    widgets[w.type](w, body, force);
  }
  $("#grid").style.gridTemplateColumns = `repeat(${columns.length}, minmax(0, 1fr))`;
  $("#grid").replaceChildren(...columns);
}

let rainTimer;
function startRain(enabled) {
  clearInterval(rainTimer);
  const canvas = $("#rain"), ctx = canvas.getContext("2d");
  canvas.hidden = !enabled || matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (canvas.hidden) return;
  const size = 16, glyphs = "アイウエオカキクケコサシスセソタチツテト0123456789";
  let drops = [];
  const resize = () => {
    canvas.width = innerWidth; canvas.height = innerHeight;
    drops = Array.from({ length: Math.ceil(innerWidth / size) }, () => Math.random() * -50);
  };
  resize();
  onresize = resize;
  rainTimer = setInterval(() => {
    if (document.hidden) return;
    // Fade the previous frame to leave trails.
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "rgba(0,0,0,0.08)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--accent");
    ctx.font = size + "px monospace";
    drops.forEach((y, i) => {
      ctx.fillText(glyphs[Math.floor(Math.random() * glyphs.length)], i * size, y * size);
      drops[i] = y * size > canvas.height && Math.random() > 0.975 ? 0 : y + 1;
    });
  }, 60);
}

// Settings saved by version 1.0 get the new look and the example sublists.
function upgrade(saved) {
  if (saved.theme?.style) return saved;
  const { columns, customCss } = { ...DEFAULTS.theme, ...saved.theme };
  saved.theme = { ...DEFAULTS.theme, columns, customCss };
  const links = saved.widgets.find((w) => w.type === "links");
  if (links && !links.groups) links.groups = structuredClone(DEFAULTS.widgets[0].groups);
  store.set({ config: saved });
  return saved;
}

function tick() {
  const now = new Date();
  $("#clock").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  $("#date").textContent = now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
}

async function save(next) {
  if (!next || !Array.isArray(next.widgets) || next.widgets.some((w) => !w || typeof w !== "object"))
    throw new Error('The settings need a "widgets" list.');
  config = next;
  await store.set({ config });
  render();
}

const listKey = (w) => (w.type === "news" ? "feeds" : "items");

function fillEditor() {
  const selected = $("#addWidget").value, group = $("#addGroup").value;
  $("#json").value = JSON.stringify(config, null, 2);
  $("#error").textContent = "";
  $("#addWidget").replaceChildren(...config.widgets
    .map((w, i) => ["links", "status", "news"].includes(w.type) && el("option", { value: i, textContent: w.title || w.type }))
    .filter(Boolean));
  if ([...$("#addWidget").options].some((o) => o.value === selected)) $("#addWidget").value = selected;
  showGroupField(group);
  fillEntries();
}

// "" means no sublist; "new" shows the name box; "g:Name" is an existing sublist.
function showGroupField(selected = "") {
  const w = config.widgets[$("#addWidget").value];
  const select = $("#addGroup");
  select.replaceChildren(
    el("option", { value: "", textContent: "No sublist" }),
    ...(w?.groups || []).map((g) => el("option", { value: "g:" + g.name, textContent: g.name })),
    el("option", { value: "new", textContent: "+ New sublist..." }));
  select.value = [...select.options].some((o) => o.value === selected) ? selected : "";
  select.hidden = w?.type !== "links";
  $("#newGroup").hidden = select.hidden || select.value !== "new";
}

// Every saved entry, each with a remove button.
function fillEntries() {
  const rows = [];
  config.widgets.forEach((w, i) => {
    const lists = [[null, w[listKey(w)]], ...(w.groups || []).map((g, j) => [j, g.items])];
    for (const [j, list] of lists) {
      (list || []).forEach((item, k) => {
        const where = (w.title || w.type) + (j === null ? "" : " / " + w.groups[j].name);
        const button = el("button", { type: "button", textContent: "Remove" });
        button.onclick = () => trySave(() => {
          const next = draft();
          const target = next.widgets[i];
          (j === null ? target[listKey(target)] : target.groups[j].items).splice(k, 1);
          if (j !== null && !target.groups[j].items.length) target.groups.splice(j, 1);
          return next;
        });
        rows.push(el("li", {}, el("span", { textContent: `${where}: ${item.name}` }), button));
      });
    }
  });
  $("#entries").replaceChildren(...rows);
}

// The text box as it is now, so unsaved edits are not lost.
const draft = () => JSON.parse($("#json").value);

function addPending(next) {
  const name = $("#addName").value.trim(), url = $("#addUrl").value.trim();
  if (!name && !url) return next;
  if (!name || !url) throw new Error("Fill in both the name and the URL.");
  if (toUrl(url) === "#") throw new Error("That URL is not a web address.");
  const w = next.widgets[$("#addWidget").value];
  if (!w) throw new Error("Add a links, status or news widget first.");
  const choice = w.type === "links" ? $("#addGroup").value : "";
  const groupName = choice === "new" ? $("#newGroup").value.trim() : choice.slice(2);
  if (choice === "new" && !groupName) throw new Error("Type a name for the new sublist.");
  let list = (w[listKey(w)] ||= []);
  if (groupName) {
    w.groups ||= [];
    let group = w.groups.find((g) => g.name.toLowerCase() === groupName.toLowerCase());
    if (!group) w.groups.push((group = { name: groupName, items: [] }));
    list = group.items ||= [];
  }
  list.push({ name, url });
  if (choice === "new") {
    const saved = w.groups.find((g) => g.name.toLowerCase() === groupName.toLowerCase()).name;
    $("#addGroup").add(new Option(saved, "g:" + saved));
    $("#addGroup").value = "g:" + saved;
  }
  return next;
}

function toast(message) {
  $("#toast").textContent = message;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $("#toast").textContent = ""; }, 2500);
}

async function trySave(read) {
  try { await save(await read()); fillEditor(); return true; }
  catch (e) { $("#error").textContent = "Not saved: " + e.message; return false; }
}

const clearAdd = () => { $("#addName").value = ""; $("#addUrl").value = ""; $("#newGroup").value = ""; };

$("#edit").onclick = () => { clearAdd(); fillEditor(); showGroupField(); $("#settings").showModal(); };
$("#cancel").onclick = () => $("#settings").close();
$("#refresh").onclick = () => render(true);
$("#addWidget").onchange = () => showGroupField();
$("#addGroup").onchange = () => {
  $("#newGroup").hidden = $("#addGroup").value !== "new";
  if (!$("#newGroup").hidden) $("#newGroup").focus();
};
$("#save").onclick = async () => {
  if (await trySave(() => addPending(draft()))) {
    clearAdd();
    $("#settings").close();
    toast("> Settings saved");
  }
};
$("#add").onsubmit = async (e) => {
  e.preventDefault();
  if (await trySave(() => addPending(draft()))) { clearAdd(); toast("> Added and saved"); $("#addName").focus(); }
};
$("#reset").onclick = () => { if (confirm("Replace your settings with the defaults?")) trySave(() => structuredClone(DEFAULTS)); };
$("#import").onchange = async (e) => {
  const file = e.target.files[0];
  if (file) await trySave(async () => JSON.parse(await file.text()));
  e.target.value = "";
};
$("#export").onclick = () => {
  const href = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: "application/json" }));
  el("a", { href, download: "tabdash-backup.json" }).click();
};
$("#search").onsubmit = (e) => {
  e.preventDefault();
  const q = $("#q").value.trim();
  if (!q) return;
  location.href = /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(q) ? toUrl(q) : (config.searchUrl || DEFAULTS.searchUrl) + encodeURIComponent(q);
};

tick();
setInterval(tick, 1000);
store.get("config").then((s) => { config = s.config ? upgrade(s.config) : structuredClone(DEFAULTS); render(); });
