import React from "react";
import "../../backend/templates/graphiques_donnees.css";
import { cleCellule, cleDonnee, type ProprietesChiffre } from "./explications";
import { PasDeDonnees } from "./GraphiquesComparaison";
import { useLang } from "./i18n";
import type { ChartDataItem, Slide } from "./SlideCanvas";

/* Slides de données du studio : tableau de bord, courbes comparées, cascade, entonnoir, colonnes empilées, carte de
   chaleur, nuage de points. Même calcul que backend/graphiques.py et même balisage que
   backend/templates/graphiques_donnees.html, avec la même feuille de style. */

export const LAYOUTS_POINTS = ["kpi_grid", "dual_line", "waterfall", "funnel", "scatter_plot"] as const;
export const LAYOUTS_DONNEES = [...LAYOUTS_POINTS, "stacked_columns", "heatmap"] as const;

const NIVEAUX_CHALEUR = 5;

interface PropsGraphique {
  slide: Slide;
  /** Rend un chiffre cliquable (son explication) ; clé de explications.ts. */
  propsChiffre: (cle: string) => ProprietesChiffre;
}

const NOMBRE_CELLULE =
  /([-+\u2212]?\d+(?:[\u00a0\u202f\u2009 ]\d{3}(?!\d))*(?:[.,]\d+)*)(?:\s?(milliards?|millions?|milliers?|Mds?|bn|Bn|B|k|K|M)(?![A-Za-zÀ-ÿ]))?/;

/** Le nombre d'une cellule de tableau, unité comprise : « 1,2 M€ » → 1 200 000. */
export const nombreCellule = (texte: string): number | null => {
  const corr = NOMBRE_CELLULE.exec(texte);
  if (!corr) return null;
  let base = corr[1].replace(/[\u00a0\u202f\u2009 ]/g, "").replace("\u2212", "-");
  const mult = corr[2] ?? "";
  if (base.includes(",") && base.includes(".")) {
    const decimale = Math.max(base.lastIndexOf(","), base.lastIndexOf("."));
    base = `${base.slice(0, decimale).replace(/[.,]/g, "")}.${base.slice(decimale + 1)}`;
  } else if ((base.match(/[.,]/g) ?? []).length > 1 || (!mult && /^[-+]?[1-9]\d{0,2}[.,]\d{3}$/.test(base))) {
    base = base.replace(/[.,]/g, "");
  }
  const m = mult.toLowerCase();
  const facteur =
    m === "k" || m.startsWith("millier") ? 1e3 : mult === "M" || m.startsWith("million") ? 1e6 : mult ? 1e9 : 1;
  return Number(base.replace(",", ".")) * facteur;
};

/** Ce qu'il manque pour que départ + variations = arrivée ; 0 si le compte est bon, aux arrondis près. */
export const ecartCascade = (items: ChartDataItem[]): number => {
  if (items.length < 3) return 0;
  const valeurs = items.map((it) => it.value);
  const ecart = valeurs[valeurs.length - 1] - valeurs.slice(0, -1).reduce((s, v) => s + v, 0);
  return Math.abs(ecart) <= Math.max(...valeurs.map(Math.abs)) * 0.01 + 1e-9 ? 0 : ecart;
};

const texteValeur = (it: ChartDataItem) => it.display_value || String(it.value);
const texteReference = (it: ChartDataItem) => it.compare_display_value || String(it.compare_value);
const fort = (it: { highlight: boolean }) => (it.highlight ? " is-highlight" : "");

const TableauDeBord: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const { lang } = useLang();
  const items = (slide.chart_data ?? []).slice(0, 6);
  if (items.length < 2) return <PasDeDonnees />;
  const nomReference = slide.series_labels?.[1]?.trim();
  const colonnes = [3, 5, 6].includes(items.length) ? 3 : 2;
  return (
    <div className="gd gd-kpi" style={{ "--gd-colonnes": colonnes } as React.CSSProperties}>
      {items.map((it, idx) => {
        const valeur = texteValeur(it);
        const taille = valeur.length <= 6 ? "grand" : valeur.length <= 10 ? "moyen" : "petit";
        const ref = it.compare_value;
        return (
          <div key={idx} {...propsChiffre(cleDonnee(idx))} className={`gd-carte${fort(it)}`}>
            <span className="gd-texte gd-kpi-label">{it.label}</span>
            <span className={`gd-valeur gd-kpi-valeur is-${taille}`}>{valeur}</span>
            {ref != null && (
              <span className="gd-texte gd-kpi-ref">
                <b>{it.value > ref ? "▲" : it.value < ref ? "▼" : "="}</b>{" "}
                {nomReference ? `${nomReference}${lang === "en" ? ": " : " : "}` : ""}
                {texteReference(it)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
};

const CourbesComparees: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const items = (slide.chart_data ?? []).slice(0, 8);
  if (items.length < 2 || items.some((it) => it.compare_value == null)) return <PasDeDonnees />;
  const toutes = items.flatMap((it) => [it.value, it.compare_value ?? 0]);
  const mini = Math.min(...toutes);
  const maxi = Math.max(...toutes);
  const etendue = maxi - mini || Math.abs(maxi) || 1;
  const pas = 86 / (items.length - 1);
  const y = (v: number) => 88 - ((v - mini) / etendue) * 74;
  const points = items.map((it, idx) => ({ it, x: 7 + idx * pas, y: y(it.value), yRef: y(it.compare_value ?? 0) }));
  const trace = (cle: "y" | "yRef") =>
    points
      .map((p, i) => {
        if (i === 0) return `M ${p.x} ${p[cle]}`;
        const avant = points[i - 1];
        const cx = (avant.x + p.x) / 2;
        return `C ${cx} ${avant[cle]}, ${cx} ${p[cle]}, ${p.x} ${p[cle]}`;
      })
      .join(" ");
  const largeur = `${Math.min(pas, 14)}%`;
  const series = (slide.series_labels ?? []).map((s) => s.trim());
  return (
    <>
      {series.length > 1 && series.every(Boolean) && (
        <div className="gd-legende">
          <span>
            <i className="gd-puce-trait" />
            {series[0]}
          </span>
          <span>
            <i className="gd-puce-trait is-ref" />
            {series[1]}
          </span>
        </div>
      )}
      <div className="gd gd-panneau">
        <div className="gd-trace">
          <svg className="gd-lignes" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="gd-ligne is-ref" d={trace("yRef")} />
            <path className="gd-ligne" d={trace("y")} />
          </svg>
          {points.map((p, idx) => {
            const dessus = p.it.value >= (p.it.compare_value ?? 0);
            return (
              <div
                key={idx}
                {...propsChiffre(cleDonnee(idx))}
                className={`gd-releve${fort(p.it)}`}
                style={{ left: `${p.x}%`, width: largeur }}
              >
                <i className="gd-point is-ref" style={{ top: `${p.yRef}%` }} />
                <span className={`gd-valeur gd-note is-ref ${dessus ? "est-dessous" : "est-dessus"}`} style={{ top: `${p.yRef}%` }}>
                  {texteReference(p.it)}
                </span>
                <i className="gd-point" style={{ top: `${p.y}%` }} />
                <span className={`gd-valeur gd-note ${dessus ? "est-dessus" : "est-dessous"}`} style={{ top: `${p.y}%` }}>
                  {texteValeur(p.it)}
                </span>
              </div>
            );
          })}
        </div>
        <div className="gd-axe">
          {points.map((p, idx) => (
            <span key={idx} className={`gd-texte${fort(p.it)}`} style={{ left: `${p.x}%`, width: largeur }}>
              {p.it.label}
            </span>
          ))}
        </div>
      </div>
    </>
  );
};

const Cascade: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const items = slide.chart_data ?? [];
  if (items.length < 3) return <PasDeDonnees />;
  const estTotal = (idx: number) => idx === 0 || idx === items.length - 1;
  let courant = 0;
  const bornes = items.map((it, idx) => {
    const depart = estTotal(idx) ? 0 : courant;
    courant = depart + it.value;
    return { depart, arrivee: courant };
  });
  const niveaux = bornes.flatMap((b) => [b.depart, b.arrivee]);
  const bas = Math.min(0, ...niveaux);
  const echelle = 90 / (Math.max(0, ...niveaux) - bas || 1);
  return (
    <div className="gd gd-panneau">
      <div className="gd-cascade">
        <i className="gd-zero" style={{ bottom: `${-bas * echelle}%` }} />
        {items.map((it, idx) => {
          const { depart, arrivee } = bornes[idx];
          const affiche = texteValeur(it);
          const signe = estTotal(idx) || /^[-+\u2212]/.test(affiche) ? "" : it.value >= 0 ? "+" : "\u2212";
          const genre = estTotal(idx) ? "total" : it.value >= 0 ? "hausse" : "baisse";
          return (
            <div key={idx} {...propsChiffre(cleDonnee(idx))} className={`gd-marche${fort(it)}`}>
              <div
                className={`gd-barre est-${genre}`}
                style={{
                  bottom: `${(Math.min(depart, arrivee) - bas) * echelle}%`,
                  height: `${Math.max(0.6, Math.abs(arrivee - depart) * echelle)}%`,
                }}
              >
                <span className="gd-valeur">{signe + affiche}</span>
              </div>
              {idx < items.length - 1 && <i className="gd-lien" style={{ bottom: `${(arrivee - bas) * echelle}%` }} />}
            </div>
          );
        })}
      </div>
      <div className="gd-pied">
        {items.map((it, idx) => (
          <span key={idx} className={`gd-texte${fort(it)}`}>
            {it.label}
          </span>
        ))}
      </div>
    </div>
  );
};

const Entonnoir: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const items = (slide.chart_data ?? []).slice(0, 6);
  const maxi = Math.max(0, ...items.map((it) => it.value));
  if (items.length < 2 || maxi <= 0 || items.some((it) => it.value < 0)) return <PasDeDonnees />;
  const largeurs = items.map((it) => Math.max(6, (it.value / maxi) * 100));
  const unFort = items.some((it) => it.highlight);
  return (
    <div className="gd gd-entonnoir">
      {items.map((it, idx) => {
        const haut = (100 - largeurs[idx]) / 2;
        const bas = (100 - Math.min(largeurs[idx + 1] ?? largeurs[idx], largeurs[idx])) / 2;
        return (
          <div key={idx} {...propsChiffre(cleDonnee(idx))} className={`gd-etape${fort(it)}`}>
            <span className="gd-texte gd-etape-label">{it.label}</span>
            <div
              className={`gd-trapeze${it.highlight || !unFort ? " est-plein" : ""}`}
              style={{ clipPath: `polygon(${haut}% 0, ${100 - haut}% 0, ${100 - bas}% 100%, ${bas}% 100%)` }}
            />
            <span className="gd-valeur gd-etape-valeur">{texteValeur(it)}</span>
          </div>
        );
      })}
    </div>
  );
};

type Boite = [number, number, number, number];
type Place = "droite" | "gauche" | "dessous" | "dessus";

/** Pose chaque libellé autour de son point sans chevauchement si possible (cadre de 1000 × 360). */
const placesNuage = (points: { x: number; y: number; label: string; valeurs: string }[]): Place[] => {
  const chevauche = (p: Boite, q: Boite) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  const occupes: Boite[] = points.map((p) => [p.x * 10 - 11, p.y * 3.6 - 11, p.x * 10 + 11, p.y * 3.6 + 11]);
  return points.map((p, idx) => {
    const x = p.x * 10;
    const y = p.y * 3.6;
    const l = Math.max(p.label.length * 10.5, p.valeurs.length * 9.5);
    const boites: [Place, Boite][] = [
      ["droite", [x + 14, y - 23, x + 14 + l, y + 23]],
      ["gauche", [x - 14 - l, y - 23, x - 14, y + 23]],
      ["dessous", [x - l / 2, y + 13, x + l / 2, y + 59]],
      ["dessus", [x - l / 2, y - 59, x + l / 2, y - 13]],
    ];
    const autres = occupes.filter((_, i) => i !== idx);
    const libre = boites.find(
      ([, b]) => b[0] >= 0 && b[2] <= 1000 && b[1] >= 0 && b[3] <= 360 && !autres.some((o) => chevauche(b, o)),
    );
    const [place, boite] = libre ?? boites[x < 600 ? 0 : 1];
    occupes.push(boite);
    return place;
  });
};

const NuageDePoints: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const items = (slide.chart_data ?? [])
    .slice(0, 10)
    .map((it, position) => ({ it, position }))
    .filter(({ it }) => it.compare_value != null);
  if (items.length < 3) return <PasDeDonnees />;
  const position = (valeurs: number[]) => {
    const mini = Math.min(...valeurs);
    const maxi = Math.max(...valeurs);
    return valeurs.map((v) => (maxi === mini ? 50 : 10 + ((v - mini) / (maxi - mini)) * 80));
  };
  const xs = position(items.map(({ it }) => it.value));
  const ys = position(items.map(({ it }) => it.compare_value ?? 0));
  const points = items.map(({ it }, i) => ({
    x: xs[i],
    y: 100 - ys[i],
    label: it.label,
    valeurs: `${texteValeur(it)} · ${texteReference(it)}`,
  }));
  const places = placesNuage(points);
  const [axeX, axeY] = (slide.series_labels ?? []).map((s) => s.trim());
  return (
    <div className="gd gd-panneau gd-nuage">
      {axeY && <div className="gd-texte gd-axe-y">↑ {axeY}</div>}
      <div className="gd-trace gd-plan">
        {points.map((p, i) => (
          <div
            key={i}
            {...propsChiffre(cleDonnee(items[i].position))}
            className={`gd-repere est-${places[i]}${fort(items[i].it)}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            <i />
            <span className="gd-repere-texte">
              <b>{p.label}</b>
              <span className="gd-valeur">{p.valeurs}</span>
            </span>
          </div>
        ))}
      </div>
      {axeX && <div className="gd-texte gd-axe-x">{axeX} →</div>}
    </div>
  );
};

/** Lignes non vides du tableau, avec leur position d'origine (clé des explications). */
const lignesDuTableau = (slide: Slide) => {
  const colonnes = slide.table_data?.columns ?? [];
  const lignes = (slide.table_data?.rows ?? [])
    .map((cellules, position) => ({ cellules: colonnes.map((_, j) => cellules[j] ?? ""), position }))
    .filter(({ cellules }) => cellules.some((c) => c.trim()));
  return { colonnes, lignes };
};

const ColonnesEmpilees: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const { colonnes, lignes } = lignesDuTableau(slide);
  const valeurs = lignes.map(({ cellules }) => cellules.slice(1).map(nombreCellule));
  const maxi = Math.max(0, ...valeurs.map((l) => l.reduce<number>((s, v) => s + (v ?? 0), 0)));
  if (colonnes.length < 3 || lignes.length < 2 || maxi <= 0 || valeurs.some((l) => l.some((v) => v === null || v < 0))) {
    return <PasDeDonnees />;
  }
  const forte = slide.table_data?.highlight_column ?? null;
  const parties = colonnes.map((_, j) => j).slice(1);
  const ordre = [...parties.filter((j) => j === forte), ...parties.filter((j) => j !== forte)];
  return (
    <>
      <div className="gd-legende">
        {parties.map((j) => (
          <span key={j}>
            <i className={`gd-ton-${ordre.indexOf(j)}`} />
            {colonnes[j]}
          </span>
        ))}
      </div>
      <div className="gd gd-panneau">
        <div className="gd-piles">
          {lignes.map(({ cellules, position }, i) => (
            <div key={position} className="gd-pile">
              {parties.map((j) => {
                const hauteur = ((valeurs[i][j - 1] ?? 0) / maxi) * 100;
                if (hauteur <= 0) return null;
                const taille = hauteur >= 9 ? "" : hauteur >= 5 ? " is-serre" : " is-cache";
                return (
                  <div
                    key={j}
                    {...propsChiffre(cleCellule(position, j))}
                    className={`gd-segment gd-ton-${ordre.indexOf(j)}${taille}`}
                    style={{ height: `${hauteur}%` }}
                    title={`${cellules[0]} · ${colonnes[j]} : ${cellules[j]}`}
                  >
                    <span className="gd-valeur">{cellules[j]}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="gd-pied">
          {lignes.map(({ cellules, position }) => (
            <span key={position} className="gd-texte">
              {cellules[0]}
            </span>
          ))}
        </div>
      </div>
    </>
  );
};

const CarteDeChaleur: React.FC<PropsGraphique> = ({ slide, propsChiffre }) => {
  const { colonnes, lignes } = lignesDuTableau(slide);
  const connues = lignes
    .flatMap(({ cellules }) => cellules.slice(1).map((texte) => ({ texte, v: nombreCellule(texte) })))
    .filter((c): c is { texte: string; v: number } => c.v !== null);
  if (colonnes.length < 3 || lignes.length < 2 || connues.length < 4) return <PasDeDonnees />;
  const mini = connues.reduce((m, c) => (c.v < m.v ? c : m));
  const maxi = connues.reduce((m, c) => (c.v > m.v ? c : m));
  const etendue = maxi.v - mini.v;
  const classe = (texte: string) => {
    const v = nombreCellule(texte);
    if (v === null) return "gd-case";
    const niveau =
      etendue <= 0
        ? Math.floor(NIVEAUX_CHALEUR / 2)
        : Math.min(NIVEAUX_CHALEUR - 1, Math.floor(((v - mini.v) / etendue) * NIVEAUX_CHALEUR));
    return `gd-case gd-niveau-${niveau}`;
  };
  return (
    <div className="gd gd-chaleur">
      <table>
        <thead>
          <tr>
            {colonnes.map((c, j) => (
              <th key={j} scope="col" className="gd-texte">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map(({ cellules, position }) => (
            <tr key={position}>
              <th scope="row" className="gd-texte">
                {cellules[0]}
              </th>
              {cellules.slice(1).map((texte, k) => (
                <td key={k} {...propsChiffre(cleCellule(position, k + 1))} className={classe(texte)}>
                  <span className="gd-valeur">{texte}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="gd-echelle" aria-hidden="true">
        <span>{mini.texte}</span>
        {Array.from({ length: NIVEAUX_CHALEUR }, (_, n) => (
          <i key={n} className={`gd-niveau-${n}`} />
        ))}
        <span>{maxi.texte}</span>
      </div>
    </div>
  );
};

export const GraphiqueDonnees: React.FC<PropsGraphique> = (props) => {
  switch (props.slide.layout) {
    case "kpi_grid":
      return <TableauDeBord {...props} />;
    case "dual_line":
      return <CourbesComparees {...props} />;
    case "waterfall":
      return <Cascade {...props} />;
    case "funnel":
      return <Entonnoir {...props} />;
    case "scatter_plot":
      return <NuageDePoints {...props} />;
    case "stacked_columns":
      return <ColonnesEmpilees {...props} />;
    case "heatmap":
      return <CarteDeChaleur {...props} />;
    default:
      return null;
  }
};
