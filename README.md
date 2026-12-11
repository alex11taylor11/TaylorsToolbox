# Taylor's Toolbox

A PM toolbox of 20 graph makers. Each tool works the same way: type or paste data into the table on the left, press **Generate**, and the chart appears on the right.

| Group | Tool | Folder | Good for |
|---|---|---|---|
| Board pack | **KPI Scorecard** | `tools/scorecard/` | Latest value, sparkline and RAG status for each KPI |
| Board pack | **Waterfall Bridge** | `tools/waterfall/` | Explaining how one total became another |
| Board pack | **Risk Heatmap** | `tools/risk/` | Likelihood × impact, with arrows showing which way risks moved |
| Board pack | **Benefits Realisation** | `tools/benefits/` | Planned vs actual vs forecast benefit, gap shaded |
| Board pack | **OKR Progress Rings** | `tools/okr/` | Progress on each objective's key results |
| Plan & deliver | **Roadmap Timeline** | `tools/roadmap/` | Workstream swimlanes with progress, milestones and a today line |
| Plan & deliver | **Delivery Forecast** | `tools/forecast/` | Burn-up with best / likely / worst finish from velocity |
| Plan & deliver | **Dependency Wheel** | `tools/dependency/` | Which teams depend on which (chord diagram) |
| Plan & deliver | **Calendar Heatmap** | `tools/calendar/` | Daily activity across a year |
| Prioritise & decide | **Priority Matrix** | `tools/priority/` | Impact vs effort: quick wins, big bets, fill-ins, time sinks |
| Prioritise & decide | **Comparison Radar** | `tools/radar/` | Scoring up to 4 options across shared criteria |
| Prioritise & decide | **Slope Chart** | `tools/slope/` | Before vs after for each measure |
| Customers & markets | **Conversion Funnel** | `tools/funnel/` | Step-by-step conversion and the biggest drop-off |
| Customers & markets | **Marimekko Chart** | `tools/marimekko/` | Segment size and share in one chart |
| Customers & markets | **Waffle Chart** | `tools/waffle/` | Shares as 100 squares, dots or people |
| Trends over time | **Bar Chart Race** | `tools/race/` | Animated ranked bars over time |
| Trends over time | **Bump Chart** | `tools/bump/` | Rankings changing over time |
| Trends over time | **Streamgraph** | `tools/stream/` | How the mix shifts over time |
| Structure & flow | **Voronoi Treegraph** | `tools/voronoi/` | Breaking a total down across up to 3 levels |
| Structure & flow | **Flow Diagram (Sankey)** | `tools/sankey/` | Money, effort or people flowing between stages |

The home page (`index.html`) groups the tools with thumbnails and filter buttons. To add a tool, add a line to the `TOOLS` list in `index.html`, a folder in `tools/`, and a thumbnail in `assets/thumbs/`.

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
