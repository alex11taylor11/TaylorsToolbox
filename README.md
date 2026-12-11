# Taylor's Toolbox

A small PM toolbox of graph makers. Each tool works the same way: type or paste data into the table on the left, press **Generate**, and the chart appears on the right.

| Tool | Folder | Good for |
|---|---|---|
| **Voronoi Treegraph** | `tools/voronoi/` | Breaking a total down across up to 3 levels (budget, portfolio, org) |
| **Roadmap Timeline** | `tools/roadmap/` | Workstream swimlanes with progress, milestones and a today line |
| **Flow Diagram (Sankey)** | `tools/sankey/` | Money, effort or people flowing between stages |
| **Priority Matrix** | `tools/priority/` | Impact vs effort: quick wins, big bets, fill-ins, time sinks |
| **Comparison Radar** | `tools/radar/` | Scoring up to 4 options across shared criteria |

The home page (`index.html`) links to each tool with a thumbnail.

## Use it

Open `index.html` in a browser. No build step or internet connection is needed: the libraries live in `lib/`.

Every tool shares these features:

- Paste rows straight from Excel / Google Sheets into any cell (tab-separated columns fill across).
- `Enter` moves down a row; `Ctrl/Cmd + Enter` generates.
- **Load sample** shows example data; **Clear all** starts fresh.
- Pick a palette, then **Download SVG / PNG**.
- Your table is saved in the browser automatically (per tool, on this device only).

Dates in the roadmap accept `2026-03-14`, `14/03/2026` (day first) or `14 Mar 2026`.

## Structure

```
index.html            Taylor's Toolbox home page
assets/toolbox.css    shared styles
assets/toolbox.js     shared table, saving, tooltip and export helpers
assets/thumbs/        home-page thumbnails
tools/<name>/         one folder per tool (index.html + app.js)
lib/                  d3, d3-sankey, d3-voronoi-treemap
```

Built with [d3](https://d3js.org), [d3-sankey](https://github.com/d3/d3-sankey) and [d3-voronoi-treemap](https://github.com/Kcnarf/d3-voronoi-treemap).
