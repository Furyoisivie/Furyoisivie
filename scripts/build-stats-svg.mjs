#!/usr/bin/env node
/**
 * Writes assets/github-stats.svg: public GitHub stats + latest public repos,
 * in the README's navy style. Replaces the github-readme-stats card, whose
 * fixed value column overlaps long French labels.
 *
 * Env: GH_TOKEN or GITHUB_TOKEN (required, read-only public data),
 *      GH_USERNAME (default Furyoisivie), OUTPUT_PATH (default assets/github-stats.svg)
 * On failure the existing SVG is left untouched and the script exits 0.
 */

import fs from "node:fs";

const LOGIN = process.env.GH_USERNAME || "Furyoisivie";
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const OUTPUT = process.env.OUTPUT_PATH || "assets/github-stats.svg";

const query = `query($login:String!){user(login:$login){
  contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions totalRepositoriesWithContributedCommits}
  repositoriesContributedTo(first:1,contributionTypes:[COMMIT,PULL_REQUEST,ISSUE]){totalCount}
  repositories(first:100,privacy:PUBLIC,ownerAffiliations:OWNER,orderBy:{field:PUSHED_AT,direction:DESC}){
    totalCount nodes{name description stargazerCount isFork primaryLanguage{name color}}}}}`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

async function fetchStats() {
  if (!TOKEN) throw new Error("GH_TOKEN missing");
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  if (!res.ok) throw new Error(`GraphQL ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user;
}

export function render(u) {
  const c = u.contributionsCollection;
  const repos = u.repositories.nodes.filter((r) => !r.isFork);
  const stars = repos.reduce((n, r) => n + r.stargazerCount, 0);
  const tiles = [
    ["DÉPÔTS PUBLICS", u.repositories.totalCount],
    ["ÉTOILES", stars],
    ["COMMITS · 12 MOIS", c.totalCommitContributions],
    ["PULL REQUESTS", c.totalPullRequestContributions],
    ["ISSUES", c.totalIssueContributions],
    ["CONTRIBUÉ À", u.repositoriesContributedTo.totalCount],
  ];
  const shown = repos.slice(0, 6);
  const rows = Math.ceil(shown.length / 2);
  const H = 250 + rows * 62;

  const tileSvg = tiles.map(([label, value], i) => `
    <g transform="translate(${56 + i * 184},132)">
      <text class="m" font-size="10" letter-spacing="1.8" fill="#60A5FA">${label}</text>
      <text class="s" y="44" font-size="36" font-weight="300" fill="#F1F5F9">${value}</text>
    </g>`).join("");

  const repoSvg = shown.map((r, i) => {
    const x = 56 + (i % 2) * 552, y = 230 + Math.floor(i / 2) * 62;
    const lang = r.primaryLanguage;
    return `
    <g transform="translate(${x},${y})">
      <rect width="536" height="50" rx="10" fill="#0F1A2E" stroke="#1E3A6B"/>
      <text class="m" x="16" y="21" font-size="13" fill="#BFDBFE">${esc(cut(r.name, 34))}</text>
      <text class="m" x="16" y="38" font-size="10" fill="#94A3B8">${esc(cut(r.description || "—", 78))}</text>
      ${lang ? `<circle cx="${520 - lang.name.length * 6.4 - 12}" cy="17" r="4.5" fill="${esc(lang.color || "#60A5FA")}"/>
      <text class="m" x="520" y="21" font-size="10.5" text-anchor="end" fill="#94A3B8">${esc(lang.name)}</text>` : ""}
      ${r.stargazerCount ? `<text class="m" x="520" y="38" font-size="10" text-anchor="end" fill="#7DD3FC">★ ${r.stargazerCount}</text>` : ""}
    </g>`;
  }).join("");

  const desc = tiles.map(([l, v]) => `${l.toLowerCase()} ${v}`).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 ${H}" width="1200" height="${H}" role="img" aria-labelledby="gs-title gs-desc">
  <title id="gs-title">Statistiques GitHub publiques de @${esc(LOGIN)}</title>
  <desc id="gs-desc">${esc(desc)}. Derniers dépôts publics : ${esc(shown.map((r) => r.name).join(", "))}.</desc>
  <defs>
    <linearGradient id="gs-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1220"/><stop offset="1" stop-color="#070B14"/></linearGradient>
    <style>
      .s { font-family: Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif; }
      .m { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace; }
    </style>
  </defs>
  <rect x="8" y="8" width="1184" height="${H - 16}" rx="18" fill="url(#gs-bg)" stroke="#1E3A6B"/>
  <text class="m" x="56" y="58" font-size="11" letter-spacing="2.6" fill="#60A5FA">GITHUB EN BREF · DONNÉES PUBLIQUES</text>
  <text class="s" x="54" y="96" font-size="25" font-weight="300" fill="#F1F5F9">Ce que je publie, <tspan font-style="italic" fill="#BFDBFE">en chiffres</tspan>.</text>
  ${tileSvg}
  <line x1="56" y1="204" x2="1144" y2="204" stroke="#1E3A6B"/>
  <text class="m" x="56" y="222" font-size="10" letter-spacing="1.8" fill="#60A5FA" dy="-4">DERNIERS DÉPÔTS PUBLICS</text>${repoSvg}
</svg>
`;
}

try {
  fs.writeFileSync(OUTPUT, render(await fetchStats()));
  console.log(`Wrote ${OUTPUT}`);
} catch (e) {
  console.warn(`Stats not refreshed: ${e.message}`);
}
