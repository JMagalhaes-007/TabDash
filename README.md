<h1 align="center">TabDash</h1>

<p align="center">A customisable new-tab dashboard for Firefox. It runs as an extension, with no server to host.</p>

![TabDash with the Matrix theme](docs/screenshots/dashboard.png)

Inspired by [Homepage](https://github.com/gethomepage/homepage) and [Glance](https://github.com/glanceapp/glance).

*Screenshots use sample weather, news and service data.*

## Contents

- [Features](#features)
- [Install](#install)
- [Using TabDash](#using-tabdash)
- [Themes and animations](#themes-and-animations)
- [Where your data is kept](#where-your-data-is-kept)
- [Privacy and permissions](#privacy-and-permissions)
- [How it works](#how-it-works)

## Features

| Widget | What it does |
|---|---|
| 🔗 Links | Your sites with icons, in foldable sublists |
| ⛅ Weather | Forecast for any city |
| 🕒 Clock | Time in any city |
| 📰 News | Headlines from RSS or Atom feeds |
| 📡 Services | Shows what is online |
| ✅ To-do | A simple checklist |
| 📅 Calendar | This month at a glance |
| 📝 Notes | A scratchpad that saves as you type |

Also: a movable and resizable grid, eight built-in themes, custom backgrounds, a choice of search engine, Firefox Sync, and export/import of your whole setup.

## Install

Requires **Firefox 140** or newer.

### Try it

1. Click **Code → Download ZIP** on this page and unzip it.
2. Open `about:debugging#/runtime/this-firefox` in Firefox.
3. Click **Load Temporary Add-on** and select `tabdash/manifest.json`.
4. Open a new tab.

A temporary add-on is removed when Firefox closes.

### Install permanently

1. Zip the **contents** of the `tabdash` folder, so that `manifest.json` is at the top level of the zip.
2. Upload it at [addons.mozilla.org/developers](https://addons.mozilla.org/developers/) and choose **On your own** (unlisted).
3. Download the signed `.xpi` and open it in Firefox.

## Using TabDash

### Add a widget

Click **+ Add widget** and pick one from the list.

![List of widgets](docs/screenshots/add-widget.png)

For weather and clocks, type a city and choose the right match.

![Searching for Paris](docs/screenshots/city-search.png)

### Edit links and sublists

Hover over a links widget and click **⚙**. You can rename links, change their addresses, reorder them, move them between sublists, and create, rename, reorder or delete sublists. Click **Save** when you're done.

![Link editor](docs/screenshots/link-editor.png)

### Arrange the layout

Click **Arrange**. Drag a title to move a widget, or its bottom-right corner to resize it. With a title focused, arrow keys move the widget and Shift + arrow keys resize it. Click **Done** to finish.

### Monitor your own services

Edit a Services widget and add a name and address, such as `http://192.168.1.1`. TabDash shows the response time. GitHub, Cloudflare, Discord and Reddit presets show their official status.

### Change the search engine

Open **Customize → Search**. Choose your Firefox default, one of the listed engines, or enter your own address with `%s` where the search words go.

## Themes and animations

Open **Customize** to pick a theme, change its colours, or upload and export theme files.

![Customize window](docs/screenshots/themes.png)

![Navy Blue theme](docs/screenshots/navy-theme.png)

**Background animation** options:

- Matrix code, snow, twinkling stars or bubbles
- **My own particles:** your symbols or emoji, with direction, speed, amount and size
- **My own GIF or video:** a GIF, image, MP4 or WebM up to 25 MB

Use **Strength** to make the background fainter or bolder. Drawn animations stay off if your system asks for reduced motion.

A theme file looks like this:

```json
{
  "background": "#010a03",
  "card": "#04140ae0",
  "text": "#b8ffc8",
  "accent": "#00ff66",
  "effects": true,
  "animation": "custom",
  "particles": { "chars": "♥★", "direction": "up", "speed": 3, "amount": 60, "size": 18 },
  "customCss": ""
}
```

Theme files can include CSS, which can load content from other sites, so only upload themes you trust. GIFs and videos are not part of theme files.

## Where your data is kept

Everything is stored in your Firefox profile, on your computer.

### Sync with your Firefox account

1. Sign in to Firefox on each desktop computer and tick **Add-ons** in its Sync settings.
2. Open **Customize → Firefox Sync** and turn on **Sync with my Firefox account**.

Links, widgets, layout, themes, notes and to-dos sync, up to about 100 KB. Background GIFs and videos do not. If two computers change things before syncing, the newer change wins. Firefox decides when to upload, so changes may take a while to appear. Firefox for Android does not sync this data.

Removing the extension deletes it. To back up or move to another PC:

1. Open **Customize → Export my setup**.
2. On the other PC, install TabDash and open **Customize → Import a setup**.

The export holds your notes and to-dos as readable text, so keep it private.

## Privacy and permissions

TabDash has no account of its own and no analytics. Data leaves your computer through Firefox Sync only if you turn sync on.

| Permission | Why |
|---|---|
| Access to all websites | Check services, read feeds and load site icons |
| Storage, unlimited storage | Save your settings and background file |
| Search | Search with your Firefox default engine |

It connects to the sites in your links (for icons), your services, your feeds, your search engine and [Open-Meteo](https://open-meteo.com/) (weather and city search).

## How it works

TabDash is plain HTML, CSS and JavaScript, with no build step.

| File in `tabdash/` | Purpose |
|---|---|
| `manifest.json` | Tells Firefox to replace the new-tab page |
| `newtab.html`, `style.css` | Page and design |
| `newtab.js` | Widgets, layout, themes, animations, backup |
| `picker.js` | Widget picker and editors |
| `themes.js`, `defaults.js` | Built-in themes and starting setup |
| `background.js` | Opens TabDash from the toolbar button |
