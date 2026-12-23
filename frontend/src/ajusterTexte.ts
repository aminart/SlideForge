/**
 * Texte trop long : réduit les titres puis le texte courant jusqu'à ce que la slide tienne dans son cadre 16:9.
 * Même méthode que ajusterTexteSlide dans backend/templates/deck.html, pour que l'atelier montre ce que
 * l'export affichera, sans texte coupé ni sorti des blocs.
 */

const TITRES = ".sf-headline, .sf-quote-body, .sf-stat-figure";
const TEXTES =
  ".sf-kicker-wrap, .sf-hero-meta-item, .sf-stat-note, .sf-contrast-label, .sf-contrast-text, .sf-pillar-title, " +
  ".sf-pillar-desc, .sf-timeline-label, .sf-timeline-text, .sf-split-item, .sf-takeaway-pill, .sf-bleed-caption, " +
  ".sf-quote-author, .sf-bar-label, .sf-bar-value, .gd-texte, .gd-kpi-valeur, .gd-legende, .rc-titre, " +
  ".rc-detail, .rc-repere";
// Un titre ou un chiffre sur une ligne : seul un mot trop large compte (les jambages dépassent toujours un peu).
const LIGNES = ".sf-headline, .sf-quote-body, .sf-stat-figure";
const BOITES = ".sf-contrast-card, .sf-pillar-card, .sf-timeline-card, .sf-split-copy, .sf-donut-copy, .gd-carte, .rc-carte";
// Le texte peut mordre sur la moitié des marges de la slide, jamais au-delà.
const ZONE =
  `${TITRES}, ${TEXTES}, .sf-split-list, .sf-bar-row, .sf-timeline-card, .sf-pillar-card, .sf-contrast-card, ` +
  ".sf-takeaway-pills, .sf-spark-panel, .sf-diagram-stage, .sf-custom-svg-wrap, .gd, .rc";

// [texte courant, titres] : d'abord les titres (jusqu'à 70 %), puis le texte, puis encore les titres (55 %).
const ETAPES: ReadonlyArray<readonly [number, number]> = [
  [1, 0.92],
  [1, 0.84],
  [1, 0.76],
  [1, 0.7],
  [0.92, 0.7],
  [0.84, 0.66],
  [0.76, 0.62],
  [0.7, 0.58],
  [0.7, 0.55],
];

const ATTR_BASE = "data-fit-base";

/** Les zones de saisie gardent la hauteur de leur texte quand la taille des lettres change. */
function recalerZonesDeSaisie(slide: HTMLElement): void {
  slide.querySelectorAll<HTMLTextAreaElement>("textarea.sf-edit").forEach((zone) => {
    zone.style.height = "0px";
    zone.style.height = `${Math.max(zone.scrollHeight, 24)}px`;
  });
}

function horsZoneSure(slide: HTMLElement): boolean {
  const cadre = slide.getBoundingClientRect();
  if (!cadre.width || !slide.offsetWidth) return false;
  const echelle = cadre.width / slide.offsetWidth;
  const style = getComputedStyle(slide);
  const haut = cadre.top + (parseFloat(style.paddingTop) || 0) * 0.5 * echelle;
  const bas = cadre.bottom - (parseFloat(style.paddingBottom) || 0) * 0.5 * echelle;
  // La place prise par un visuel sur le côté n'est jamais disponible pour le texte.
  const marge = (padding: string, reserve: string) => {
    const pris = parseFloat(style.getPropertyValue(reserve)) || 0;
    return (pris + ((parseFloat(padding) || 0) - pris) * 0.5) * echelle;
  };
  const gauche = cadre.left + marge(style.paddingLeft, "--reserve-gauche");
  const droite = cadre.right - marge(style.paddingRight, "--reserve-droite");
  return Array.from(slide.querySelectorAll<HTMLElement>(ZONE)).some((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return false;
    return r.top < haut - 1 || r.bottom > bas + 1 || r.left < gauche - 1 || r.right > droite + 1;
  });
}

/** La slide déborde-t-elle encore (texte hors du cadre, coupé dans un bloc ou mot plus large que sa ligne) ? */
export function slideDeborde(slide: HTMLElement): boolean {
  if (slide.scrollHeight > slide.clientHeight + 2) return true;
  const ligneTropLarge = Array.from(slide.querySelectorAll<HTMLElement>(LIGNES)).some((el) => {
    // Une zone de saisie dépasse exprès de son bloc de quelques pixels (cadre de survol) : c'est elle qu'on mesure.
    const cible = el.querySelector<HTMLElement>("textarea") ?? el;
    return cible.scrollWidth > cible.clientWidth + 2;
  });
  // En hauteur seulement : en largeur, les boutons d'édition (×) dépassent exprès des blocs.
  const boiteDebordee = Array.from(slide.querySelectorAll<HTMLElement>(BOITES)).some(
    (el) => el.scrollHeight > el.clientHeight + 4,
  );
  return ligneTropLarge || boiteDebordee || horsZoneSure(slide);
}

function reduire(slide: HTMLElement, selecteur: string, echelle: number): void {
  slide.querySelectorAll<HTMLElement>(selecteur).forEach((el) => {
    if (!el.hasAttribute(ATTR_BASE)) {
      el.setAttribute(ATTR_BASE, String(parseFloat(getComputedStyle(el).fontSize) || 16));
    }
    el.style.fontSize = `${(parseFloat(el.getAttribute(ATTR_BASE) || "16") * echelle).toFixed(1)}px`;
  });
}

/** Chiffre de la jauge : il doit tenir sur une ligne à l'intérieur de l'anneau. */
function ajusterChiffreJauge(slide: HTMLElement): void {
  slide.querySelectorAll<HTMLElement>(".sf-donut-stat").forEach((el) => {
    el.style.fontSize = "";
    const anneau = el.closest<HTMLElement>(".sf-donut-stage");
    if (!anneau) return;
    const place = anneau.offsetWidth * 0.66;
    const largeur = el.scrollWidth;
    if (largeur > place) {
      const base = parseFloat(getComputedStyle(el).fontSize) || 70;
      el.style.fontSize = `${Math.max(24, Math.floor((base * place) / largeur))}px`;
    }
  });
}

/** Remet les tailles d'origine, puis réduit pas à pas. Renvoie true si la slide déborde encore à la fin. */
export function ajusterTexteSlide(slide: HTMLElement): boolean {
  slide.querySelectorAll<HTMLElement>(`[${ATTR_BASE}]`).forEach((el) => {
    el.style.fontSize = "";
    el.removeAttribute(ATTR_BASE);
  });
  ajusterChiffreJauge(slide);
  recalerZonesDeSaisie(slide);
  if (!slideDeborde(slide)) return false;
  for (const [texte, titres] of ETAPES) {
    reduire(slide, TEXTES, texte);
    reduire(slide, TITRES, titres);
    recalerZonesDeSaisie(slide);
    if (!slideDeborde(slide)) return false;
  }
  return true;
}
