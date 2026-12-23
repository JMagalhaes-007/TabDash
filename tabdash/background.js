browser.browserAction.onClicked.addListener(() => browser.tabs.create({ url: "newtab.html" }));

// Firefox Sync. storage.local stays the working copy; storage.sync holds a
// second copy split into pieces, because each synced item is limited to 8 KB.
const local = browser.storage.local, sync = browser.storage.sync;
const PIECE = 7000, TOTAL = 98000;
const isUserData = (key) => /^(notes|todo):/.test(key);
const bytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

async function snapshot() {
  const all = await local.get(null);
  const data = Object.fromEntries(Object.keys(all).filter(isUserData).sort().map((k) => [k, all[k]]));
  // Nothing to send until you have changed or written something.
  if (!all.config && !Object.keys(data).length) return null;
  return JSON.stringify({ config: all.config || null, data });
}

function split(text) {
  const pieces = [];
  for (let i = 0; i < text.length;) {
    let length = 6000;
    while (bytes(text.slice(i, i + length)) > PIECE) length = Math.floor(length * 0.8);
    pieces.push(text.slice(i, i + length));
    i += length;
  }
  return pieces;
}

async function readRemote() {
  const all = await sync.get(null);
  if (!all.meta) return null;
  const text = Array.from({ length: all.meta.count }, (_, i) => all["p" + i] ?? "").join("");
  // Pieces may still be arriving, so only accept a complete copy.
  return text.length === all.meta.length ? { text, stamp: all.meta.stamp } : null;
}

const status = (message, error = false) => local.set({ syncStatus: { message, error, at: Date.now() } });

async function push(text) {
  const pieces = split(text);
  const items = { meta: { count: pieces.length, length: text.length, stamp: Date.now() } };
  pieces.forEach((piece, i) => { items["p" + i] = piece; });
  const size = Object.entries(items).reduce((sum, [key, value]) => sum + key.length + bytes(value), 0);
  if (size > TOTAL) return status("Too big to sync (limit about 100 KB). Shorten your notes.", true);
  try {
    const old = Object.keys(await sync.get(null)).filter((key) => !(key in items));
    if (old.length) await sync.remove(old);
    await sync.set(items);
    await local.set({ syncBase: text, syncStamp: items.meta.stamp });
    await status("Saved for sync");
  } catch (e) {
    await status("Could not sync: " + e.message, true);
  }
}

async function pull(remote) {
  const { config, data = {} } = JSON.parse(remote.text);
  if (config !== null && !Array.isArray(config?.widgets)) return status("The synced copy is not readable.", true);
  await local.set({ syncBase: remote.text, syncStamp: remote.stamp });
  await local.remove(Object.keys(await local.get(null)).filter((k) => isUserData(k) && !(k in data)));
  await local.set({ ...Object.fromEntries(Object.entries(data).filter(([k]) => isUserData(k))), ...(config && { config }) });
  await local.set({ syncApplied: remote.stamp });
  await status("Updated from your other computer");
}

// When both sides changed, the newer change wins.
async function reconcile() {
  const state = await local.get(["syncOn", "syncBase", "syncStamp", "changedAt"]);
  if (!state.syncOn) return;
  const mine = await snapshot(), remote = await readRemote();
  const changed = mine !== null && mine !== state.syncBase;
  if (remote && remote.stamp !== state.syncStamp && remote.text !== mine) {
    if (changed && state.changedAt > remote.stamp) await push(mine);
    else await pull(remote);
  } else if (changed) await push(mine);
}

// Run one sync step at a time.
let queue = Promise.resolve(), timer;
const run = (task) => (queue = queue.then(task).catch((e) => status("Could not sync: " + e.message, true)));
const later = () => { clearTimeout(timer); timer = setTimeout(() => run(reconcile), 1500); };

browser.storage.onChanged.addListener(async (changes, area) => {
  if (area === "sync") return later();
  if (!Object.keys(changes).some((k) => k === "config" || isUserData(k))) return;
  if ((await snapshot()) !== (await local.get("syncBase")).syncBase) {
    await local.set({ changedAt: Date.now() });
    later();
  }
});

browser.runtime.onMessage.addListener((message) => {
  if (message.type === "sync-check") return run(async () => ({ found: !!(await readRemote()) }));
  if (message.type === "sync-off") return run(() => local.set({ syncOn: false }));
  if (message.type !== "sync-on") return;
  return run(async () => {
    await local.set({ syncOn: true });
    const mine = await snapshot(), remote = await readRemote();
    if (remote && message.use === "synced") return pull(remote);
    if (mine) return push(mine);
    await status("On. Waiting for your setup to arrive or for your first change.");
  });
});

run(reconcile);
