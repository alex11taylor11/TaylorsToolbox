/* Taylor's Toolbox: the list of tools, used by the home page and the presenter.
 * To add a tool: add a line here, a folder in tools/, and a thumbnail in assets/thumbs/.
 */
(function () {
  'use strict';
  const GROUPS = [
    { id: 'board', name: 'Board pack', lede: 'The questions every board asks: are we on track, where did the money go, and what could hurt us?' },
    { id: 'deliver', name: 'Plan & deliver', lede: 'Timelines, forecasts and the connections between teams.' },
    { id: 'decide', name: 'Prioritise & decide', lede: 'Compare options and agree what matters most.' },
    { id: 'market', name: 'Customers & markets', lede: 'Where customers drop off, who owns which market, and how the mix breaks down.' },
    { id: 'trends', name: 'Trends over time', lede: 'Movement, momentum and shifting rankings.' },
    { id: 'structure', name: 'Structure & flow', lede: 'How a whole splits into parts, and how things move between them.' },
  ];
  // [group, id, name, badge, colour, description, chips]
  const TOOLS = [
    ['board', 'scorecard', 'KPI Scorecard', 'Scorecard', '#2a9d8f', 'Tiles with the latest number, trend sparkline and red/amber/green status against target.', ['Board packs', 'Monthly reporting', 'Exec dashboards']],
    ['board', 'waterfall', 'Waterfall Bridge', 'Bridge', '#1982c4', 'Walk from one total to another, step by step, to show exactly why a number changed.', ['Budget variance', 'Benefits bridge', 'Forecast changes']],
    ['board', 'risk', 'Risk Heatmap', 'Risk', '#e63946', 'Likelihood × impact grid with arrows showing which risks got worse or better.', ['Risk committees', 'Programme boards', 'Audit']],
    ['board', 'benefits', 'Benefits Realisation', 'Benefits', '#8ac926', 'Cumulative planned vs actual benefit with forecast to completion and the gap shaded.', ['Business cases', 'Value tracking', 'Investment reviews']],
    ['board', 'okr', 'OKR Progress Rings', 'OKRs', '#f15bb5', 'Concentric progress rings for each objective, with a marker for where you should be.', ['Quarterly OKRs', 'Strategy reviews', 'Team goals']],
    ['deliver', 'roadmap', 'Roadmap Timeline', 'Timeline', '#1982c4', 'Workstream swimlanes with progress bars, milestones and a live "today" line.', ['Project plans', 'Release roadmaps', 'Status reports']],
    ['deliver', 'forecast', 'Delivery Forecast', 'Forecast', '#ff595e', 'Burn-up chart that projects best, likely and worst finish dates from recent velocity.', ['Sprint reviews', 'Release dates', 'Scope creep']],
    ['deliver', 'dependency', 'Dependency Wheel', 'Network', '#6a4c93', 'A chord diagram of which teams depend on which, sized by how much.', ['Portfolio planning', 'PI planning', 'Platform cases']],
    ['deliver', 'calendar', 'Calendar Heatmap', 'Activity', '#0077b6', 'A square per day coloured by activity, with the busiest day and longest streak.', ['Deployments', 'Incidents', 'Usage patterns']],
    ['decide', 'priority', 'Priority Matrix', 'Prioritise', '#2a9d8f', 'Plot initiatives by impact and effort to find quick wins, big bets and time sinks.', ['Backlog triage', 'Roadmap planning', 'Workshops']],
    ['decide', 'radar', 'Comparison Radar', 'Compare', '#f8961e', "Score up to four options across shared criteria and see each one's shape side by side.", ['Vendor selection', 'Option appraisal', 'Team health']],
    ['decide', 'slope', 'Slope Chart', 'Before/after', '#2a9d8f', 'Before and after for each measure, with rises in green and falls in red.', ['Year on year', 'Pre/post change', 'Survey results']],
    ['market', 'funnel', 'Conversion Funnel', 'Funnel', '#ff595e', 'A flowing funnel with conversion between each step and the biggest drop-off called out.', ['Sign-up flows', 'Sales pipeline', 'Onboarding']],
    ['market', 'marimekko', 'Marimekko Chart', 'Market map', '#1982c4', 'Segment size and share in one picture: who leads where, and how big each market is.', ['Market share', 'Portfolio mix', 'Strategy']],
    ['market', 'waffle', 'Waffle Chart', 'Share', '#8ac926', 'Shares as 100 squares, dots or people, so "1 in 4" lands instantly.', ['Survey results', 'NPS', 'Customer mix']],
    ['trends', 'race', 'Bar Chart Race', 'Animated', '#ff924c', 'Animated ranked bars that grow and overtake each other over time. Press play.', ['Adoption', 'Market share', 'Channel shift']],
    ['trends', 'bump', 'Bump Chart', 'Rankings', '#9b5de5', 'How rankings change from period to period, with the biggest climbers called out.', ['League tables', 'Product rankings', 'Regions']],
    ['trends', 'stream', 'Streamgraph', 'Composition', '#00bbf9', 'Flowing stacked areas that show how the mix shifts over time.', ['Effort mix', 'Revenue streams', 'Traffic sources']],
    ['structure', 'voronoi', 'Voronoi Treegraph', 'Hierarchy', '#ff595e', 'Show how a total breaks down across up to three levels, as a circle of organic cells.', ['Budget breakdown', 'Portfolio mix', 'Org structure']],
    ['structure', 'sankey', 'Flow Diagram', 'Flow', '#6a4c93', 'Follow money, effort or people as they split and merge from stage to stage.', ['Funding to spend', 'User journeys', 'Resourcing']],
  ].map(([group, id, name, badge, color, desc, chips]) => ({ group, id, name, badge, color, desc, chips }));

  // Where each tool keeps its table, so the presenter can tell which tools you have used.
  const storageKey = (id) => (id === 'voronoi' ? 'voronoi-treegraph-v1' : `toolbox-${id}-v1`);
  const used = (id) => { try { return sessionStorage.getItem(storageKey(id)) != null; } catch (e) { return false; } };

  window.ToolboxTools = { GROUPS, TOOLS, storageKey, used };
})();
