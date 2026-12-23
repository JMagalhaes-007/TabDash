# TabDash

A Matrix-style new-tab dashboard for Firefox. It runs entirely as an extension, with no server to host.

Inspired by [Homepage](https://github.com/gethomepage/homepage) and [Glance](https://github.com/glanceapp/glance).

## Features

- **Add widget** list, with a settings form for each widget: weather and clocks by city name, news feeds, services, to-do, calendar, notes
- **Links** with site icons, organised into foldable sublists (Movies, Social, or your own)
- **Service status**: response time for any web address, or the official status from Statuspage sites such as GitHub and Cloudflare
- **News** from any RSS or Atom feed
- **Weather** from [Open-Meteo](https://open-meteo.com/), no API key needed
- **Notes**, a clock and a search bar
- **Themes**: eight built in, including Matrix, Cyberpunk, Navy Blue and Dark, plus colour pickers and theme upload
- **Grid layout**: move and resize widgets with **Arrange**
- **Multiple clocks** in any time zone
- **Customisable** widgets, columns, colours and CSS
- **Move to another PC**: export your whole setup, including notes and to-dos, to one file and import it elsewhere

## Install

Requires Firefox 140 or newer.

1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `manifest.json`.
4. Open a new tab.

A temporary add-on is removed when Firefox closes. For a permanent install, zip the files (with `manifest.json` at the top level) and get the zip signed as an unlisted add-on at [addons.mozilla.org](https://addons.mozilla.org/developers/).

## Customise

Click **Customize** to add or remove links, services and feeds. The text box in the same window holds the full configuration.

Widget types are `links`, `status`, `news`, `weather`, `notes`, `clock`, `todo` and `calendar`. Positions use a 12-column grid (`x`, `y`, `w`, `h`). A links widget with sublists looks like this:

```json
{
  "type": "links",
  "title": "My domains",
  "x": 0, "y": 0, "w": 4, "h": 10,
  "items": [{ "name": "GitHub", "url": "github.com" }],
  "groups": [
    { "name": "Movies", "items": [{ "name": "IMDb", "url": "imdb.com" }] }
  ]
}
```

To monitor a Statuspage service, add `"kind": "statuspage"` and use its `/api/v2/status.json` address.

### Themes

Pick a theme or change its colours under **Customize → Theme**. **Export theme** saves it as a file that others can load with **Upload theme**. A theme file looks like this:

```json
{ "background": "#010a03", "card": "#04140ae0", "text": "#b8ffc8", "accent": "#00ff66", "rain": true, "effects": true, "customCss": "" }
```

Theme files can include CSS, which can load content from other sites, so only upload themes you trust.

The weather widget defaults to Porto. Use its ⚙ button to pick another city, or **Add widget** for more.

## Privacy and permissions

Settings and notes are stored locally in Firefox, and the extension has no analytics.

It asks for access to all websites so it can check your services and read your feeds. It connects to the sites in your links (for icons), your services, your feeds and Open-Meteo (including the city names you search).

## Move to another PC

1. On the old PC, open **Customize → Export my setup**.
2. Copy the file to the new PC and install TabDash there.
3. Open **Customize → Import a setup** and pick the file.

The file contains your notes and to-dos as plain text, so don't share or publish it.