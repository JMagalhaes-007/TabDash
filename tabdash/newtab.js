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

// Open-Meteo weather codes.
function describe(code) {
  if (code === 0) return ["☀️", "Clear"];
  if (code <= 3) return ["⛅", "Cloudy"];
  if (code <= 48) return ["🌫️", "Fog"];
  if (code <= 67 || (code >= 80 && code <= 82)) return ["🌧️", "Rain"];
  if (code <= 86) return ["❄️", "Snow"];
  return ["⛈️", "Storm"];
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
        current: "temperature_2m,wind_speed_10m,weather_code", daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max", forecast_days: 1 });
      const d = await (await get("https://api.open-meteo.com/v1/forecast?" + q)).json();
      const [icon, sky] = describe(d.current.weather_code);
      body.replaceChildren(
        el("div", { className: "weather-now" }, el("span", { className: "emoji", textContent: icon }),
          el("span", { className: "big", textContent: Math.round(d.current.temperature_2m) + "°" }),
          el("span", { textContent: sky })),
        el("div", { className: "muted", textContent:
          `${Math.round(d.daily.temperature_2m_min[0])}° to ${Math.round(d.daily.temperature_2m_max[0])}° · rain ${d.daily.precipitation_probability_max[0]}% · wind ${Math.round(d.current.wind_speed_10m)} km/h` }));
    } catch { body.textContent = "Weather unavailable"; }
  },

  todo(w, body) {
    const key = "todo:" + w.title;
    const input = el("input", { type: "text", placeholder: "Add a task and press Enter" });
    const list = el("ul");
    let tasks = [];
    const draw = () => list.replaceChildren(...tasks.map((task, i) => {
      const box = el("input", { type: "checkbox", checked: task.done });
      box.onchange = () => { task.done = box.checked; store.set({ [key]: tasks }); };
      const remove = el("button", { type: "button", textContent: "×", title: "Delete task" });
      remove.onclick = () => { tasks.splice(i, 1); store.set({ [key]: tasks }); draw(); };
      return el("li", {}, el("label", {}, box, el("span", { textContent: task.text })), remove);
    }));
    input.onkeydown = (e) => {
      if (e.key !== "Enter" || !input.value.trim()) return;
      tasks.push({ text: input.value.trim(), done: false });
      input.value = "";
      store.set({ [key]: tasks });
      draw();
    };
    store.get(key).then((s) => { tasks = s[key] || []; draw(); });
    body.classList.add("todo");
    body.append(input, list);
  },

  calendar(w, body) {
    const shown = new Date();
    shown.setDate(1);
    const draw = () => {
      const year = shown.getFullYear(), month = shown.getMonth(), today = new Date().toDateString();
      const move = (step, label) => {
        const button = el("button", { type: "button", textContent: label });
        button.onclick = () => { shown.setMonth(month + step); draw(); };
        return button;
      };
      // Weeks start on Monday.
      const cells = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => el("span", { className: "muted", textContent: d }));
      for (let i = (shown.getDay() + 6) % 7; i > 0; i--) cells.push(el("span"));
      for (let day = 1; day <= new Date(year, month + 1, 0).getDate(); day++) {
        const isToday = new Date(year, month, day).toDateString() === today;
        cells.push(el("span", { textContent: day, className: isToday ? "today" : "" }));
      }
      body.replaceChildren(
        el("div", { className: "cal-head" }, move(-1, "‹"),
          el("strong", { textContent: shown.toLocaleDateString([], { month: "long", year: "numeric" }) }), move(1, "›")),
        el("div", { className: "cal" }, ...cells));
    };
    draw();
  },

  clock(w, body) {
    body.append(el("div", { className: "big time" }), el("div", { className: "muted day" }));
    body.dataset.zone = w.timeZone || "";
    showTime(body);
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
  document.body.classList.toggle("plain", t.effects === false);
  ensureLayout(config.widgets);
  const cards = [];
  config.widgets.forEach((w, i) => {
    if (!Object.hasOwn(widgets, w.type)) return;
    const body = el("div", { className: "body" });
    const title = el("h2", { textContent: w.title || w.type, tabIndex: arranging ? 0 : -1 });
    const gear = el("button", { type: "button", textContent: "⚙", title: "Widget settings" });
    const remove = el("button", { type: "button", textContent: "×", title: "Remove widget" });
    gear.onclick = () => openWidget(w.type, i);
    const grip = el("div", { className: "grip", title: "Drag to resize" });
    const card = el("section", {}, title, el("div", { className: "tools" }, gear, remove), body, grip);
    place(card, w);
    title.onpointerdown = (e) => drag(e, i, card, false);
    grip.onpointerdown = (e) => drag(e, i, card, true);
    title.onkeydown = (e) => nudge(e, i);
    remove.onclick = () => {
      if (!confirm(`Remove the "${w.title || w.type}" widget?`)) return;
      config.widgets.splice(i, 1);
      store.set({ config });
      render();
    };
    cards[i] = card;
    widgets[w.type](w, body, force);
  });
  $("#grid").replaceChildren(...cards.filter(Boolean));
}

const COLS = 12;
const HEIGHTS = { todo: 7, calendar: 7, links: 10, notes: 4, status: 5, weather: 3, news: 10, clock: 3 };
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.round(v) || min));
let arranging = false;

// Gives a position to widgets that have none, keeping the old column order.
function ensureLayout(list) {
  const placed = list.filter((w) => Number.isFinite(w.x) && Number.isFinite(w.y));
  const width = Math.floor(COLS / clamp(config.theme?.columns || 3, 1, 4));
  for (const w of list) {
    w.w = clamp(w.w || width, 2, COLS);
    w.h = clamp(w.h || HEIGHTS[w.type] || 4, 2, 40);
    if (placed.includes(w)) { w.x = clamp(w.x, 0, COLS - w.w); w.y = clamp(w.y, 0, 500); continue; }
    w.x = Math.min(COLS - w.w, (clamp(w.column || 1, 1, 4) - 1) * width);
    w.y = 0;
    while (placed.some((o) => overlaps(w, o))) w.y++;
    placed.push(w);
  }
}

function place(card, w) {
  card.style.gridColumn = `${w.x + 1} / span ${w.w}`;
  card.style.gridRow = `${w.y + 1} / span ${w.h}`;
}

// The widget just moved stays put; anything under it shifts down.
function settle(index) {
  const placed = [config.widgets[index]];
  const others = config.widgets.filter((_, i) => i !== index).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const w of others) {
    while (placed.some((o) => overlaps(w, o))) w.y++;
    placed.push(w);
  }
  store.set({ config });
  const cards = [...$("#grid").children];
  config.widgets.filter((w) => Object.hasOwn(widgets, w.type)).forEach((w, i) => place(cards[i], w));
}

function drag(e, index, card, resize) {
  if (!arranging || e.button !== 0) return;
  e.preventDefault();
  const w = config.widgets[index], start = { ...w, px: e.pageX, py: e.pageY };
  const gap = parseFloat(getComputedStyle($("#grid")).columnGap);
  const cellX = ($("#grid").clientWidth + gap) / COLS, cellY = 40 + gap;
  const move = (ev) => {
    const dx = Math.round((ev.pageX - start.px) / cellX), dy = Math.round((ev.pageY - start.py) / cellY);
    if (resize) {
      w.w = clamp(start.w + dx, 2, COLS - w.x);
      w.h = clamp(start.h + dy, 2, 40);
    } else {
      w.x = clamp(start.x + dx, 0, COLS - w.w);
      w.y = clamp(start.y + dy, 0, 500);
    }
    place(card, w);
  };
  const stop = () => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", stop);
    removeEventListener("pointercancel", stop);
    settle(index);
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", stop);
  addEventListener("pointercancel", stop);
}

// Arrow keys move the focused widget; with Shift they resize it.
function nudge(e, index) {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!arranging || !step) return;
  e.preventDefault();
  const w = config.widgets[index];
  if (e.shiftKey) {
    w.w = clamp(w.w + step[0], 2, COLS - w.x);
    w.h = clamp(w.h + step[1], 2, 40);
  } else {
    w.x = clamp(w.x + step[0], 0, COLS - w.w);
    w.y = clamp(w.y + step[1], 0, 500);
  }
  settle(index);
}

function showTime(body) {
  const zone = body.dataset.zone || undefined, now = new Date();
  try {
    body.querySelector(".time").textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZone: zone });
    body.querySelector(".day").textContent = now.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", timeZone: zone });
  } catch { body.querySelector(".time").textContent = "Unknown time zone"; }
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
  const hour = now.getHours();
  $("#greeting").textContent = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  $("#date").textContent = now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
  for (const body of document.querySelectorAll("[data-zone]")) showTime(body);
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
  fillTheme();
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

const COLORS = ["background", "card", "text", "accent"];
const isColor = (v) => typeof v === "string" && /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v);

function fillTheme() {
  const t = { ...DEFAULTS.theme, effects: true, ...config.theme };
  const all = [...Object.entries(THEMES), ...Object.entries(config.myThemes || {})];
  const current = all.find(([, theme]) => Object.entries(theme).every(([k, v]) => String(t[k] ?? "").toLowerCase() === String(v).toLowerCase()))?.[0];
  const scroll = $("#gallery").scrollLeft;
  $("#gallery").replaceChildren(...all.map(([name, theme]) => {
    const button = el("button", { type: "button", className: "swatch", textContent: name });
    button.setAttribute("aria-pressed", name === current);
    Object.assign(button.style, { background: theme.background, color: theme.text, borderColor: theme.accent });
    button.onclick = () => setTheme({ ...theme });
    return button;
  }));
  $("#gallery").scrollLeft = scroll;
  for (const input of document.querySelectorAll("[data-color]")) input.value = String(t[input.dataset.color]).slice(0, 7);
  for (const input of document.querySelectorAll("[data-flag]")) input.checked = !!t[input.dataset.flag];
}

const setTheme = (changes) => trySave(() => {
  const next = draft();
  next.theme = { ...next.theme, style: "custom", ...changes };
  return next;
});

// Accepts only known settings, so a wrong file cannot break the page.
function readTheme(data) {
  const source = data?.theme || data || {};
  const theme = {};
  for (const k of COLORS) if (isColor(source[k])) theme[k] = source[k];
  if (!Object.keys(theme).length) throw new Error("That file has no theme colours.");
  for (const k of ["rain", "effects"]) if (typeof source[k] === "boolean") theme[k] = source[k];
  theme.customCss = typeof source.customCss === "string" ? source.customCss : "";
  return theme;
}

function download(name, data) {
  const href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  el("a", { href, download: name }).click();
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
  $("#toast").textContent = message.replace(/^> /, "");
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
// Notes and to-dos live outside the settings, under these keys.
const isUserData = (key) => /^(notes|todo):/.test(key);

async function exportSetup() {
  const all = await store.get(null);
  const data = Object.fromEntries(Object.entries(all).filter(([key]) => isUserData(key)));
  download(`tabdash-setup-${new Date().toISOString().slice(0, 10)}.json`, { app: "tabdash", config, data });
}

async function importSetup(file) {
  const parsed = JSON.parse(await file.text());
  // Backups from older versions hold only the settings.
  const next = parsed?.app === "tabdash" ? parsed.config : parsed;
  if (!Array.isArray(next?.widgets)) throw new Error("That is not a TabDash setup file.");
  if (!confirm("Replace your current setup with the one in this file?")) return false;
  if (parsed.app === "tabdash") {
    const data = Object.entries(parsed.data || {}).filter(([key]) => isUserData(key));
    await store.remove(Object.keys(await store.get(null)).filter(isUserData));
    await store.set(Object.fromEntries(data));
  }
  await save(next);
  return true;
}

$("#import").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (await importSetup(file)) { $("#settings").close(); toast("> Setup imported"); }
  } catch (err) { $("#error").textContent = "Not imported: " + err.message; }
};
$("#export").onclick = exportSetup;
$("#themeExport").onclick = () => {
  const { style, columns, ...theme } = config.theme || DEFAULTS.theme;
  download("tabdash-theme.json", theme);
};
for (const button of document.querySelectorAll("[data-scroll]"))
  button.onclick = () => $("#gallery").scrollBy({ left: button.dataset.scroll * 300, behavior: "smooth" });

// Uploaded themes join the gallery under their file name.
const addTheme = (name, theme) => trySave(() => {
  const next = draft();
  const label = Object.hasOwn(THEMES, name) ? name + " (mine)" : name;
  next.myThemes = { ...next.myThemes, [label]: theme };
  next.theme = { ...next.theme, style: "custom", ...theme };
  return next;
});
for (const input of document.querySelectorAll("[data-color]")) input.onchange = () => {
  const key = input.dataset.color;
  // The picker has no transparency, so keep what the old colour had.
  const alpha = String(config.theme?.[key] || "").slice(7);
  setTheme({ [key]: input.value + alpha });
};
for (const input of document.querySelectorAll("[data-flag]")) input.onchange = () => setTheme({ [input.dataset.flag]: input.checked });
$("#themeFile").onchange = async (e) => {
  const file = e.target.files[0];
  if (file) {
    let theme;
    try { theme = readTheme(JSON.parse(await file.text())); }
    catch (err) { $("#error").textContent = "Theme not loaded: " + err.message; }
    if (theme && await addTheme(file.name.replace(/\.json$/i, ""), theme)) toast("> Theme applied");
  }
  e.target.value = "";
};
$("#search").onsubmit = (e) => {
  e.preventDefault();
  const q = $("#q").value.trim();
  if (!q) return;
  location.href = /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(q) ? toUrl(q) : (config.searchUrl || DEFAULTS.searchUrl) + encodeURIComponent(q);
};

$("#arrange").onclick = () => {
  arranging = !arranging;
  document.body.classList.toggle("arranging", arranging);
  $("#arrange").textContent = arranging ? "Done" : "Arrange";
  $("#arrange").setAttribute("aria-pressed", arranging);
  for (const title of document.querySelectorAll("section h2")) title.tabIndex = arranging ? 0 : -1;
  if (arranging) toast("> Drag a title to move, a corner to resize");
};

tick();
setInterval(tick, 1000);
store.get("config").then((s) => { config = s.config ? upgrade(s.config) : structuredClone(DEFAULTS); render(); });
