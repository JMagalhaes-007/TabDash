TabDash

A Matrix-style new-tab dashboard for Firefox. It runs entirely as an extension, with no server to host.

Inspired by Homepage and Glance.

Try it

Open about:debugging#/runtime/this-firefox in Firefox 140 or newer.
Click Load Temporary Add-on and pick tabdash.zip.
Open a new tab. If Firefox asks whether to keep the new page, say yes.

Features
Links with site icons, organised into foldable sublists (Movies, Social, or your own)
Service status: response time for any web address, or the official status from Statuspage sites such as GitHub and Cloudflare
News from any RSS or Atom feed
Weather from Open-Meteo, no API key needed
Notes, a clock and a search bar
Cyberpunk look with falling code, neon panels and scanlines
Customisable widgets, columns, colours and CSS
Backup export and import as a JSON file
Install

Requires Firefox 140 or newer.

Download or clone this repository.
Open about:debugging#/runtime/this-firefox.
Click Load Temporary Add-on and select manifest.json.
Open a new tab.

A temporary add-on is removed when Firefox closes. For a permanent install, zip the files (with manifest.json at the top level) and get the zip signed as an unlisted add-on at addons.mozilla.org.

Customise

Click Customize to add or remove links, services and feeds. The text box in the same window holds the full configuration.

Widget types are links, status, news, weather and notes. A links widget with sublists looks like this:

json
{
  "type": "links",
  "title": "My domains",
  "column": 1,
  "items": [{ "name": "GitHub", "url": "github.com" }],
  "groups": [
    { "name": "Movies", "items": [{ "name": "IMDb", "url": "imdb.com" }] }
  ]
}

To monitor a Statuspage service, add "kind": "statuspage" and use its /api/v2/status.json address.

To turn off the falling code, set "rain": false under theme.

The weather widget defaults to Porto. Change latitude, longitude and title for another place.

Privacy and permissions

Settings and notes are stored locally in Firefox, and the extension has no analytics.

It asks for access to all websites so it can check your services and read your feeds. It connects to the sites in your links (for icons), your services, your feeds and Open-Meteo.
