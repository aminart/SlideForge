/**
 * Convertit un schéma Mermaid (flowchart/graph, sequenceDiagram, pie) en SVG minimaliste
 * héritant des variables CSS du thème actif (--s-accent, --s-accent-2, --s-surface, --s-border, --s-ink).
 * Fonctionne 100 % hors ligne, aligné sur backend/templates/deck.html.
 */

const escXml = (str: string): string =>
  str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Libellé de schéma qui tient dans sa boîte : coupé en lignes, puis réduit si besoin, jamais tronqué.
// La largeur des lettres est estimée (0,6 em en gras), le SVG étant écrit avant d'être affiché.
// Même calcul que texteSvgAjuste dans backend/templates/deck.html.
function texteSvgAjuste(
  x: number,
  yCentre: number,
  label: string,
  largeurMax: number,
  hauteurMax: number,
  taille: number,
  attributs: string,
  ancre: "middle" | "start" = "middle",
): string {
  const mots = String(label || "").split(/\s+/).filter(Boolean);
  if (!mots.length) return "";
  let lignes = [mots.join(" ")];
  let corps = taille;
  for (; corps >= 9; corps -= 1) {
    const parLigne = Math.max(1, Math.floor(largeurMax / (corps * 0.6)));
    if (mots.some((m) => m.length > parLigne)) continue;
    lignes = [];
    let courante = "";
    for (const m of mots) {
      const essai = courante ? `${courante} ${m}` : m;
      if (essai.length > parLigne && courante) {
        lignes.push(courante);
        courante = m;
      } else {
        courante = essai;
      }
    }
    if (courante) lignes.push(courante);
    if (lignes.length * corps * 1.2 <= hauteurMax) break;
  }
  corps = Math.max(9, corps);
  const interligne = corps * 1.2;
  const y0 = yCentre - ((lignes.length - 1) * interligne) / 2 + corps * 0.35;
  const tspans = lignes
    .map((l, i) => `<tspan x="${x}" y="${(y0 + i * interligne).toFixed(1)}">${escXml(l)}</tspan>`)
    .join("");
  return `<text x="${x}" text-anchor="${ancre}" font-size="${corps}" ${attributs}>${tspans}</text>`;
}

export function renderMermaidToSvg(rawCode: string): string {
  const lines = rawCode
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("%%"));
  if (!lines.length) return "";
  const head = lines[0].toLowerCase();

  // 1. Pie chart
  if (head.startsWith("pie")) {
    const titleMatch = lines[0].match(/title\s+(.+)$/i);
    const title = titleMatch ? titleMatch[1].trim() : "";
    const slices: { label: string; val: number }[] = [];
    for (let i = 1; i < lines.length; i++) {
      const m = lines[i].match(/^"([^"]+)"\s*:\s*([0-9]+(?:[.,][0-9]+)?)/);
      if (m) slices.push({ label: m[1].trim(), val: parseFloat(m[2].replace(",", ".")) || 0 });
    }
    if (!slices.length) return "";
    const sum = slices.reduce((acc, s) => acc + s.val, 0) || 1;
    const colors = ["var(--s-accent)", "var(--s-accent-2)", "var(--s-ink-muted)", "var(--s-border)", "var(--s-accent-ink)"];
    let angle = -Math.PI / 2;
    const cx = 190;
    const cy = 200;
    const r = 132;
    const ir = 64;
    let paths = "";
    let legend = "";
    slices.forEach((s, idx) => {
      const frac = s.val / sum;
      const nextAngle = angle + frac * Math.PI * 2;
      const large = frac > 0.5 ? 1 : 0;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(nextAngle);
      const y2 = cy + r * Math.sin(nextAngle);
      const ix1 = cx + ir * Math.cos(nextAngle);
      const iy1 = cy + ir * Math.sin(nextAngle);
      const ix2 = cx + ir * Math.cos(angle);
      const iy2 = cy + ir * Math.sin(angle);
      const col = colors[idx % colors.length];
      paths += `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${ir} ${ir} 0 ${large} 0 ${ix2} ${iy2} Z" fill="${col}" opacity="${idx === 0 ? "0.95" : "0.78"}" stroke="rgba(10,15,31,0.35)" stroke-width="3"/>`;
      const ly = 115 + idx * 44;
      legend += `<rect x="366" y="${ly - 13}" width="16" height="16" rx="4" fill="${col}"/>`;
      legend += texteSvgAjuste(392, ly - 6, s.label, 220, 22, 18, 'fill="var(--s-ink)" font-family="inherit" font-weight="600"', "start");
      legend += `<text x="392" y="${ly + 20}" fill="var(--s-ink-muted)" font-family="monospace" font-size="14">${Math.round(frac * 100)} %</text>`;
      angle = nextAngle;
    });
    return `<svg viewBox="0 0 620 400" xmlns="http://www.w3.org/2000/svg">${
      title
        ? `<text x="310" y="34" text-anchor="middle" fill="var(--s-ink)" font-family="inherit" font-size="20" font-weight="700">${escXml(title)}</text>`
        : ""
    }${paths}${legend}</svg>`;
  }

  // 2. Sequence diagram
  if (head.startsWith("sequencediagram")) {
    const actors: string[] = [];
    const msgs: { from: string; to: string; dashed: boolean; label: string }[] = [];
    const addActor = (name: string) => {
      if (name && !actors.includes(name)) actors.push(name);
    };
    for (let i = 1; i < lines.length; i++) {
      const p = lines[i].match(/^(?:participant|actor)\s+([A-Za-z0-9_]+)(?:\s+as\s+(.+))?$/i);
      if (p) {
        addActor(p[2] ? p[2].trim() : p[1].trim());
        continue;
      }
      const m = lines[i].match(/^([^->:\n]+?)\s*(--?>>?)\s*([^:\n]+?)\s*:\s*(.+)$/);
      if (m) {
        const from = m[1].trim();
        const dashed = m[2].startsWith("--");
        const to = m[3].trim();
        const label = m[4].trim();
        addActor(from);
        addActor(to);
        msgs.push({ from, to, dashed, label });
      }
    }
    if (!actors.length) return "";
    const W = 640;
    const H = Math.max(360, 120 + msgs.length * 64);
    const colW = (W - 80) / Math.max(1, actors.length);
    const xs: Record<string, number> = {};
    let body = `<defs><marker id="sfPrevArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--s-accent)"/></marker></defs>`;
    actors.forEach((a, i) => {
      const cx = 40 + colW * i + colW / 2;
      xs[a] = cx;
      body += `<line x1="${cx}" y1="74" x2="${cx}" y2="${H - 26}" stroke="var(--s-border)" stroke-width="2" stroke-dasharray="6 6"/>`;
      body += `<rect x="${cx - 66}" y="22" width="132" height="44" rx="12" fill="var(--s-surface)" stroke="var(--s-accent)" stroke-width="2"/>`;
      body += texteSvgAjuste(cx, 44, a, 120, 40, 16, 'fill="var(--s-ink)" font-family="inherit" font-weight="700"');
    });
    msgs.forEach((m, i) => {
      const y = 114 + i * 62;
      const x1 = xs[m.from];
      const x2 = xs[m.to];
      const mid = (x1 + x2) / 2;
      body += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="var(--s-accent)" stroke-width="2.6"${m.dashed ? ' stroke-dasharray="6 5"' : ""} marker-end="url(#sfPrevArr)"/>`;
      body += texteSvgAjuste(mid, y - 20, m.label, Math.max(120, Math.abs(x2 - x1) - 12), 30, 17, 'fill="var(--s-ink-body)" font-family="inherit" font-weight="600"');
    });
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  }

  // 3. Flowchart / Graph (LR, RL, TD, TB)
  const dirMatch = head.match(/^(?:flowchart|graph)\s+(lr|rl|td|tb)/i);
  const horizontal = !dirMatch || dirMatch[1] === "lr" || dirMatch[1] === "rl";
  const nodes: Record<string, { id: string; label: string; shape: string }> = {};
  const order: string[] = [];
  const edges: { from: string; to: string; label: string }[] = [];

  const parseNodeToken = (tok: string): string | null => {
    const t = tok.trim();
    const m = t.match(/^([A-Za-z0-9_]+)\s*(?:\[\s*"?([^"\]]+)"?\s*\]|\(\s*"?([^"\)]+)"?\s*\)|\{\s*"?([^"\}]+)"?\s*\})?/);
    if (!m) return null;
    const id = m[1];
    const label = (m[2] || m[3] || m[4] || nodes[id]?.label || id).trim();
    const shape = m[4] ? "diamond" : m[3] ? "pill" : "rect";
    if (!nodes[id]) {
      nodes[id] = { id, label, shape };
      order.push(id);
    } else if (m[2] || m[3] || m[4]) {
      nodes[id].label = label;
      nodes[id].shape = shape;
    }
    return id;
  };

  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(/\s*(?:-->|==>|-.->|---)\s*/);
    if (parts.length >= 2) {
      for (let j = 0; j < parts.length - 1; j++) {
        const left = parts[j];
        let right = parts[j + 1];
        let edgeLabel = "";
        const lbl = right.match(/^\|([^|]+)\|\s*(.+)$/);
        if (lbl) {
          edgeLabel = lbl[1].trim();
          right = lbl[2].trim();
        }
        const a = parseNodeToken(left);
        const b = parseNodeToken(right);
        if (a && b) edges.push({ from: a, to: b, label: edgeLabel });
      }
    } else {
      parseNodeToken(lines[i]);
    }
  }
  if (!order.length) return "";

  const level: Record<string, number> = {};
  order.forEach((id) => {
    level[id] = 0;
  });
  for (let pass = 0; pass < order.length; pass++) {
    edges.forEach((e) => {
      if (level[e.to] <= level[e.from]) level[e.to] = Math.min(order.length - 1, level[e.from] + 1);
    });
  }
  const groups: Record<number, string[]> = {};
  let maxLvl = 0;
  order.forEach((id) => {
    const lv = level[id];
    if (lv > maxLvl) maxLvl = lv;
    if (!groups[lv]) groups[lv] = [];
    groups[lv].push(id);
  });

  const W = 640;
  const H = 440;
  const pos: Record<string, { x: number; y: number }> = {};
  const nodeW = horizontal ? Math.min(168, Math.floor((W - 60) / (maxLvl + 1)) - 26) : 220;
  const nodeH = horizontal ? 76 : Math.min(72, Math.floor((H - 60) / (maxLvl + 1)) - 24);

  Object.keys(groups).forEach((k) => {
    const lv = Number(k);
    const list = groups[lv];
    list.forEach((id, idx) => {
      if (horizontal) {
        const cx = 42 + nodeW / 2 + (maxLvl === 0 ? (W - 84 - nodeW) / 2 : (lv / maxLvl) * (W - 84 - nodeW));
        const cy = ((idx + 1) / (list.length + 1)) * H;
        pos[id] = { x: cx, y: cy };
      } else {
        const cx = ((idx + 1) / (list.length + 1)) * W;
        const cy = 44 + nodeH / 2 + (maxLvl === 0 ? (H - 88 - nodeH) / 2 : (lv / maxLvl) * (H - 88 - nodeH));
        pos[id] = { x: cx, y: cy };
      }
    });
  });

  let svg = `<defs><marker id="sfPrevFlow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="var(--s-accent)"/></marker></defs>`;
  edges.forEach((e) => {
    const p1 = pos[e.from];
    const p2 = pos[e.to];
    if (!p1 || !p2) return;
    const x1 = horizontal ? p1.x + nodeW / 2 : p1.x;
    const y1 = horizontal ? p1.y : p1.y + nodeH / 2;
    const x2 = horizontal ? p2.x - nodeW / 2 - 4 : p2.x;
    const y2 = horizontal ? p2.y : p2.y - nodeH / 2 - 4;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const d = horizontal
      ? `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
      : `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
    svg += `<path d="${d}" fill="none" stroke="var(--s-accent)" stroke-width="2.8" marker-end="url(#sfPrevFlow)"/>`;
    if (e.label) {
      svg += `<rect x="${mx - 44}" y="${my - 15}" width="88" height="26" rx="8" fill="var(--s-surface-strong)"/>`;
      svg += texteSvgAjuste(mx, my - 2, e.label, 80, 24, 15, 'fill="var(--s-accent-ink)" font-family="inherit" font-weight="700"');
    }
  });

  order.forEach((id, idx) => {
    const n = nodes[id];
    const p = pos[id];
    const isAccent = idx === order.length - 1;
    const rx = n.shape === "pill" ? nodeH / 2 : 16;
    svg += `<rect x="${p.x - nodeW / 2}" y="${p.y - nodeH / 2}" width="${nodeW}" height="${nodeH}" rx="${rx}" fill="${isAccent ? "var(--s-accent-soft)" : "var(--s-surface)"}" stroke="${isAccent ? "var(--s-accent)" : "var(--s-border)"}" stroke-width="${isAccent ? "2.5" : "2"}"/>`;
    svg += texteSvgAjuste(p.x, p.y, n.label, nodeW - 16, nodeH - 10, 18, 'fill="var(--s-ink)" font-family="inherit" font-weight="700"');
  });
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
}
