const DEFAULTS = {
  theme: { style: "matrix", background: "#010a03", card: "#04140aE0", text: "#b8ffc8", accent: "#00ff66", rain: true, columns: 3, customCss: "" },
  searchUrl: "https://duckduckgo.com/?q=",
  widgets: [
    { type: "links", title: "My domains", column: 1, items: [
      { name: "GitHub", url: "github.com" },
      { name: "YouTube", url: "youtube.com" },
      { name: "Wikipedia", url: "wikipedia.org" }
    ], groups: [
      { name: "Movies", items: [
        { name: "IMDb", url: "imdb.com" },
        { name: "Letterboxd", url: "letterboxd.com" },
        { name: "Netflix", url: "netflix.com" }
      ]},
      { name: "Social", items: [
        { name: "Reddit", url: "reddit.com" },
        { name: "Instagram", url: "instagram.com" },
        { name: "X", url: "x.com" }
      ]}
    ]},
    { type: "notes", title: "Notes", column: 1 },
    { type: "status", title: "Services", column: 2, items: [
      { name: "GitHub", url: "https://www.githubstatus.com/api/v2/status.json", kind: "statuspage", link: "https://www.githubstatus.com" },
      { name: "Cloudflare", url: "https://www.cloudflarestatus.com/api/v2/status.json", kind: "statuspage", link: "https://www.cloudflarestatus.com" },
      { name: "DuckDuckGo", url: "https://duckduckgo.com" }
    ]},
    { type: "weather", title: "Porto", column: 2, latitude: 41.15, longitude: -8.61 },
    { type: "news", title: "News", column: 3, limit: 10, feeds: [
      { name: "BBC", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
      { name: "Hacker News", url: "https://hnrss.org/frontpage" }
    ]}
  ]
};
