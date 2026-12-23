import DOMPurify from "dompurify";
import React from "react";
import { useLang } from "./i18n";
import { GraphiqueComparaison, LAYOUTS_COMPARAISON, PasDeDonnees } from "./GraphiquesComparaison";
import { GraphiqueDonnees, LAYOUTS_DONNEES } from "./GraphiquesDonnees";
import { CLE_STAT, cleDonnee, proprietesChiffre } from "./explications";
import { AutoText } from "./AutoText";
import { estRecommandation, Recommandations } from "./Recommandations";
import { ajusterTexteSlide } from "./ajusterTexte";
import { renderMermaidToSvg } from "./mermaidSvg";
import { CalqueVisuels, classesVisuels, lireImage, reservesVisuels, type Visuel } from "./Visuels";

export type SlideLayout =
  | "hero_title"
  | "big_stat"
  | "contrast"
  | "three_pillars"
  | "split_visual"
  | "full_bleed_image"
  | "timeline"
  | "quote"
  | "takeaway"
  | "scale_bars"
  | "donut_metric"
  | "sparkline_trend"
  | "custom_visual"
  | "column_chart"
  | "versus"
  | "stacked_share"
  | "comparison_table"
  | "kpi_grid"
  | "dual_line"
  | "waterfall"
  | "funnel"
  | "scatter_plot"
  | "stacked_columns"
  | "heatmap"
  | "recommendations"
  | "key_recommendation"
  | "finding_action";

export type SlideTheme = "dark" | "light";
export type DeckStyle = "midnight" | "editorial" | "emerald" | "cyber" | "monochrome" | "corporate";
export type DeckTransition = "cinematic" | "morph" | "slide" | "zoom" | "fade";
export type CardStyle = "flat" | "border" | "shadow" | "brutalist";
export type BgPattern = "none" | "grid" | "dots" | "gradient";

export interface CustomTheme {
  id: string;
  name: string;
  bg_light: string;
  bg_dark: string;
  text_light: string;
  text_dark: string;
  muted: string;
  accent: string;
  accent_2: string;
  font_heading: string;
  font_body: string;
  card_radius: number;
  card_style: CardStyle;
  bg_pattern: BgPattern;
  logo_data_url: string | null;
}

const contrasteSurAccent = (hex: string): string => {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return "#FFFFFF";
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.36 ? "#08111E" : "#FFFFFF";
};

export const MIME_IMAGE_GALERIE = "application/x-slideforge-image";

export interface ChartDataItem {
  label: string;
  value: number;
  display_value: string;
  highlight: boolean;
  // Seconde série (column_chart, dual_line, kpi_grid) : la même catégorie à une autre date, pour un autre groupe…
  // Pour scatter_plot, la position verticale du point.
  compare_value?: number | null;
  compare_display_value?: string;
  /** Pourquoi ce chiffre : saisi dans le studio, ouvert au clic pendant la présentation. */
  explanation?: string;
}

/** Tableau comparatif : columns[0] nomme les critères, les colonnes suivantes sont les options. */
export interface TableData {
  columns: string[];
  rows: string[][];
  highlight_column?: number | null;
  /** Explication de chaque cellule, à la même place que dans rows ; vide si aucune n'est expliquée. */
  explanations?: string[][];
}

export interface Slide {
  layout: SlideLayout;
  theme: SlideTheme;
  kicker: string;
  headline: string;
  body_items: string[];
  stat: string | null;
  /** Pourquoi ce chiffre, pour le chiffre clé et la jauge. */
  stat_explanation?: string;
  image_query: string | null;
  image_data: string | null;
  diagram_code?: string | null;
  svg_graphic?: string | null;
  custom_svg?: string | null;
  image_prompt?: string | null;
  chart_data?: ChartDataItem[];
  series_labels?: string[];
  table_data?: TableData | null;
  target_percent?: number | null;
  /** Visuels ajoutés par l'orateur, possibles sur toutes les mises en page. */
  visuals?: Visuel[];
  is_appendix?: boolean;
  speaker_notes: string;
  act?: string;
  // Points à vérifier signalés par la relecture automatique (chiffre absent du document, slide chargée…)
  alerts?: string[];
  // Passage du document qui justifie la slide, recopié mot pour mot par l'IA
  source_excerpt?: string;
}

interface SlideCanvasProps {
  slide: Slide;
  deckStyle?: DeckStyle;
  customAccent?: string;
  customTheme?: CustomTheme | null;
  subtitleFallback?: string;
  footerText?: string;
  /** Sans image, le logo du thème personnalisé est affiché. */
  footerImage?: string | null;
  editable?: boolean;
  onChange?: (patch: Partial<Slide>) => void;
  onError?: (msg: string | null) => void;
  onOverflowChange?: (overflow: boolean) => void;
  /** Clic sur un chiffre : ouvre son explication (clé de explications.ts). `saisir` faux : le curseur reste
      dans le chiffre, qui est lui-même en cours de modification. */
  onExpliquer?: (cle: string, saisir: boolean) => void;
  /** Chiffre dont l'explication est ouverte. */
  chiffreActif?: string | null;
  /** Image déposée sur la slide : le parent choisit où elle va (emplacement prévu ou visuel ajouté). */
  onImageDeposee?: (dataUrl: string, nom: string) => void;
  visuelActif?: string | null;
  onVisuelActif?: (id: string | null) => void;
  onVisuels?: (visuels: Visuel[], avecHistorique: boolean) => void;
}

// Les SVG libres (écrits par l'IA ou collés par l'utilisateur) passent par DOMPurify (liste blanche, profil SVG)
// avant d'être injectés : pas de script, de lien cliquable ni de ressource externe ; seules les références
// internes (#id, url(#id)) sont gardées.
const URL_CSS = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
DOMPurify.addHook("uponSanitizeAttribute", (_noeud, data) => {
  const valeur = data.attrValue ?? "";
  if ((data.attrName === "href" || data.attrName === "xlink:href") && !valeur.trim().startsWith("#")) {
    data.keepAttr = false;
    return;
  }
  for (const [, , cible] of valeur.matchAll(URL_CSS)) {
    if (!cible.trim().startsWith("#")) {
      data.keepAttr = false;
      return;
    }
  }
  if (/javascript:|vbscript:|data:|expression\s*\(|@import/i.test(valeur.replace(/[\s\u0000-\u001f]+/g, ""))) {
    data.keepAttr = false;
  }
});

const nettoyerSvgClient = (brut: string): string => {
  const txt = brut.trim();
  const start = txt.toLowerCase().indexOf("<svg");
  const end = txt.toLowerCase().lastIndexOf("</svg>");
  if (start === -1 || end === -1) return "";
  return DOMPurify.sanitize(txt.slice(start, end + 6), {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["a", "image", "style", "foreignObject", "animate", "animateMotion", "animateTransform", "set"],
  });
};

// « Titre : texte » : seule l'espace de chaque côté des deux-points est retirée. Les autres sont gardées, sinon
// l'espace qu'on vient de taper en fin de champ disparaît avant la lettre suivante.
const splitPair = (texte: string, labelParDefaut: string): [string, string] => {
  const idx = texte.indexOf(":");
  if (idx === -1) return [labelParDefaut, texte];
  return [texte.slice(0, idx).replace(/\s$/, ""), texte.slice(idx + 1).replace(/^\s/, "")];
};

const joinPair = (label: string, corps: string): string => (label.trim() ? `${label} : ${corps}` : corps);

export const SlideCanvas: React.FC<SlideCanvasProps> = ({
  slide,
  deckStyle = "midnight",
  customAccent,
  customTheme = null,
  subtitleFallback = "",
  footerText = "",
  footerImage = null,
  editable = true,
  onChange,
  onError,
  onOverflowChange,
  onExpliquer,
  chiffreActif = null,
  onImageDeposee,
  visuelActif = null,
  onVisuelActif,
  onVisuels,
}) => {
  const { lang, t } = useLang();
  const c = t.canvas;
  const propsChiffre = (cle: string) =>
    proprietesChiffre(slide, cle, { actif: chiffreActif, titre: c.explainFigure, onExpliquer: editable ? onExpliquer : undefined });
  const ouvrirStat = (e: React.MouseEvent) => {
    e.stopPropagation();
    onExpliquer?.(CLE_STAT, false);
  };
  const imagePied = footerImage || customTheme?.logo_data_url || null;
  const textePied = footerText.trim();
  const avecPied = Boolean(imagePied || textePied);
  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const slideSectionRef = React.useRef<HTMLElement | null>(null);
  const inputImgRef = React.useRef<HTMLInputElement | null>(null);
  const [scale, setScale] = React.useState(0.5);
  const [glisserImage, setGlisserImage] = React.useState(false);

  // Texte trop long : réduit jusqu'à tenir dans la slide, comme à l'export. L'alerte ne reste que si même
  // réduit au plus petit, le texte déborde encore.
  const signalerDebordement = React.useRef(onOverflowChange);
  signalerDebordement.current = onOverflowChange;
  React.useLayoutEffect(() => {
    const el = slideSectionRef.current;
    if (!el) return;
    let annule = false;
    const ajuster = () => {
      if (annule) return;
      const deborde = ajusterTexteSlide(el);
      signalerDebordement.current?.(deborde);
    };
    ajuster();
    document.fonts?.ready.then(ajuster).catch(() => undefined);
    return () => {
      annule = true;
    };
  }, [slide, deckStyle, customAccent, customTheme, avecPied]);

  React.useEffect(() => {
    const node = wrapperRef.current;
    if (!node) return;
    const maj = () => {
      const w = node.clientWidth;
      if (w > 0) setScale(w / 1280);
    };
    maj();
    const observer = new ResizeObserver(maj);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const update = (patch: Partial<Slide>) => {
    if (editable && onChange) onChange(patch);
  };

  const updateItem = (idx: number, val: string) => {
    const suivants = [...slide.body_items];
    while (suivants.length <= idx) suivants.push("");
    suivants[idx] = val;
    update({ body_items: suivants });
  };

  const removeItem = (idx: number) => {
    update({ body_items: slide.body_items.filter((_, i) => i !== idx) });
  };

  const addItem = (initial = "") => {
    update({ body_items: [...slide.body_items, initial] });
  };

  const traiterImage = async (fichier: File, depose = false) => {
    if (!editable) return;
    onError?.(null);
    try {
      const dataUrl = await lireImage(fichier, t.image);
      if (depose && onImageDeposee) onImageDeposee(dataUrl, fichier.name);
      else update({ image_data: dataUrl });
    } catch (err) {
      onError?.(err instanceof Error ? err.message : c.invalidImage);
    }
  };

  /** Dans le cadre prévu par la mise en page, l'image le remplit ; ailleurs, le parent décide. */
  const traiterDropImage = (e: React.DragEvent, dansCadre = false) => {
    if (!editable) return;
    const urlGalerie = e.dataTransfer.getData(MIME_IMAGE_GALERIE);
    if (urlGalerie && urlGalerie.startsWith("data:image/")) {
      e.preventDefault();
      e.stopPropagation();
      setGlisserImage(false);
      if (onImageDeposee && !dansCadre) onImageDeposee(urlGalerie, "");
      else update({ image_data: urlGalerie });
      return;
    }
    const fichier = e.dataTransfer.files?.[0];
    if (fichier) {
      e.preventDefault();
      e.stopPropagation();
      setGlisserImage(false);
      void traiterImage(fichier, !dansCadre);
    }
  };

  const accepteDropImage = (e: React.DragEvent) =>
    e.dataTransfer.types.includes(MIME_IMAGE_GALERIE) || e.dataTransfer.types.includes("Files");

  const renderKicker = () => {
    if (!editable && !slide.kicker) return null;
    return (
      <div className="sf-kicker-wrap">
        <span className="sf-kicker-dot" aria-hidden="true" />
        {editable ? (
          <input
            type="text"
            aria-label={c.kickerAria}
            className="sf-edit sf-edit-inline"
            value={slide.kicker}
            placeholder={c.kickerPh}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => update({ kicker: e.target.value })}
            // Capitales espacées : plus larges que le « ch » (largeur du zéro), d'où le facteur 1,25.
            style={{ width: `min(${(Math.max(7, (slide.kicker || c.kickerPh).length) * 1.25 + 2).toFixed(1)}ch, 900px)` }}
          />
        ) : (
          <span>{slide.kicker}</span>
        )}
      </div>
    );
  };

  const renderFileInput = () =>
    editable ? (
      <input
        ref={inputImgRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void traiterImage(f);
          e.target.value = "";
        }}
      />
    ) : null;

  const visuels = slide.visuals ?? [];

  return (
    <div
      ref={wrapperRef}
      className={`sf-canvas-wrapper ${glisserImage ? "sf-depot-image" : ""}`}
      onPointerDown={editable && visuelActif ? () => onVisuelActif?.(null) : undefined}
      onDragOver={
        editable
          ? (e) => {
              if (!accepteDropImage(e)) return;
              e.preventDefault();
              e.stopPropagation();
              setGlisserImage(true);
            }
          : undefined
      }
      onDragLeave={editable ? () => setGlisserImage(false) : undefined}
      onDrop={editable ? traiterDropImage : undefined}
    >
      {renderFileInput()}
      <div
        className="sf-canvas-stage"
        data-deck-style={deckStyle}
        data-custom-theme={customTheme ? "true" : undefined}
        data-card-style={customTheme ? customTheme.card_style : undefined}
        data-bg-pattern={customTheme ? customTheme.bg_pattern : undefined}
        style={
          {
            transform: `scale(${scale})`,
            pointerEvents: editable ? "auto" : "none",
            ...(deckStyle === "corporate" && customAccent ? { "--brand-accent": customAccent } : {}),
            ...(customTheme
              ? {
                  "--bg-light": customTheme.bg_light,
                  "--bg-dark": customTheme.bg_dark,
                  "--text-light": customTheme.text_light,
                  "--text-dark": customTheme.text_dark,
                  "--muted": customTheme.muted,
                  "--accent": customTheme.accent,
                  "--accent-2": customTheme.accent_2,
                  "--sf-font-display": customTheme.font_heading,
                  "--sf-font-body": customTheme.font_body,
                  "--card-radius": `${customTheme.card_radius}px`,
                  "--custom-on-accent": contrasteSurAccent(customTheme.accent),
                }
              : {}),
          } as React.CSSProperties
        }
      >
        <section ref={slideSectionRef} className={`sf-slide sf-layout-${slide.layout}${avecPied ? " sf-avec-pied" : ""}${classesVisuels(visuels)}`} style={reservesVisuels(visuels)} data-theme={slide.theme}>
          {slide.is_appendix && <span className="sf-appendix-flag">{c.appendixFlag}</span>}
          {/* ==================== 1. hero_title ==================== */}
          {slide.layout === "hero_title" && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.heroTitlePh}
                value={slide.headline}
                placeholder={c.heroTitlePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <div className="sf-accent-rule" />
              <div className="sf-hero-meta">
                {(slide.body_items.length > 0 ? slide.body_items : subtitleFallback ? [subtitleFallback] : []).map(
                  (item, idx) => (
                    <div key={idx} className="sf-hero-meta-item sf-item-wrap">
                      <AutoText
                        ariaLabel={`${c.heroSubPh} ${idx + 1}`}
                        value={item}
                        placeholder={c.heroSubPh}
                        readOnly={!editable}
                        onChange={(v) => updateItem(idx, v)}
                      />
                      {editable && slide.body_items.length > 0 && (
                        <button
                          type="button"
                          className="sf-inline-del"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeItem(idx);
                          }}
                          title={c.deleteItemTitle}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ),
                )}
                {editable && slide.body_items.length < 2 && (
                  <button
                    type="button"
                    className="sf-inline-add"
                    onClick={(e) => {
                      e.stopPropagation();
                      addItem(c.heroSubPh);
                    }}
                  >
                    {c.addSub}
                  </button>
                )}
              </div>
            </>
          )}

          {/* ==================== 2. big_stat ==================== */}
          {slide.layout === "big_stat" && (
            <>
              {renderKicker()}
              {editable ? (
                <input
                  type="text"
                  aria-label="Stat"
                  className={`sf-edit sf-stat-figure${slide.stat_explanation ? " sf-explique" : ""}`}
                  value={slide.stat ?? ""}
                  placeholder="84 %"
                  onClick={ouvrirStat}
                  onChange={(e) => update({ stat: e.target.value || null })}
                />
              ) : (
                <div className="sf-stat-figure">{slide.stat || c.statPh}</div>
              )}
              <AutoText
                className="sf-headline"
                ariaLabel={c.statHeadlinePh}
                value={slide.headline}
                placeholder={c.statHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <div className="sf-stat-notes">
                {slide.body_items.map((item, idx) => (
                  <div key={idx} className="sf-stat-note sf-item-wrap">
                    {editable ? (
                      <AutoText
                        ariaLabel={`Source ${idx + 1}`}
                        className="sf-edit-inline"
                        value={item}
                        placeholder={c.statNotePh}
                        onChange={(v) => updateItem(idx, v)}
                        style={{ width: `min(${Math.max(10, item.length + 2)}ch, 880px)` }}
                      />
                    ) : (
                      <span>{item}</span>
                    )}
                    {editable && (
                      <button
                        type="button"
                        className="sf-inline-del"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeItem(idx);
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {editable && slide.body_items.length < 2 && (
                  <button
                    type="button"
                    className="sf-inline-add"
                    onClick={(e) => {
                      e.stopPropagation();
                      addItem(c.statNotePh);
                    }}
                  >
                    {c.addNote}
                  </button>
                )}
              </div>
            </>
          )}

          {/* ==================== 3. contrast ==================== */}
          {slide.layout === "contrast" && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.contrastHeadlinePh}
                value={slide.headline}
                placeholder={c.contrastHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <div className="sf-contrast-grid">
                {[0, 1].map((idx) => {
                  const defaut = idx === 0 ? c.before : c.after;
                  const brut =
                    slide.body_items[idx] ??
                    (idx === 0
                      ? lang === "en"
                        ? "Before: Current state"
                        : "Avant : Situation actuelle"
                      : lang === "en"
                        ? "After: Target state"
                        : "Après : Situation cible");
                  const [label, corps] = splitPair(brut, defaut);
                  return (
                    <div key={idx} className={`sf-contrast-card ${idx === 1 ? "is-after" : "is-before"}`}>
                      <AutoText
                        className="sf-contrast-label"
                        ariaLabel={defaut}
                        value={label}
                        placeholder={defaut}
                        readOnly={!editable}
                        onChange={(v) => updateItem(idx, joinPair(v, corps))}
                      />
                      <AutoText
                        className="sf-contrast-text"
                        ariaLabel={`${defaut} text`}
                        value={corps}
                        placeholder={c.bulletPh}
                        readOnly={!editable}
                        onChange={(v) => updateItem(idx, joinPair(label, v))}
                      />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ==================== 4. three_pillars ==================== */}
          {slide.layout === "three_pillars" && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.pillarsHeadlinePh}
                value={slide.headline}
                placeholder={c.pillarsHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <div className="sf-pillars-grid">
                {[0, 1, 2].map((idx) => {
                  const brut = slide.body_items[idx] ?? `${c.pillarTitlePh} ${idx + 1} : ${c.pillarDescPh}`;
                  const hasColon = brut.includes(":");
                  const [titre, desc] = hasColon ? splitPair(brut, `${c.pillarTitlePh} ${idx + 1}`) : [brut, ""];
                  return (
                    <article key={idx} className="sf-pillar-card">
                      <div className="sf-pillar-top">
                        <span className="sf-pillar-num">0{idx + 1}</span>
                      </div>
                      <AutoText
                        className="sf-pillar-title"
                        ariaLabel={`${c.pillarTitlePh} ${idx + 1}`}
                        value={titre}
                        placeholder={c.pillarTitlePh}
                        readOnly={!editable}
                        onChange={(v) => updateItem(idx, desc ? joinPair(v, desc) : v)}
                      />
                      {(editable || desc) && (
                        <AutoText
                          className="sf-pillar-desc"
                          ariaLabel={`${c.pillarDescPh} ${idx + 1}`}
                          value={desc}
                          placeholder={c.pillarDescPh}
                          readOnly={!editable}
                          onChange={(v) => updateItem(idx, v ? joinPair(titre, v) : titre)}
                        />
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}

          {/* ==================== 5. split_visual ==================== */}
          {slide.layout === "split_visual" && (
            <div className="sf-split-grid">
              <div className="sf-split-copy">
                {renderKicker()}
                <AutoText
                  className="sf-headline"
                  ariaLabel={c.splitHeadlinePh}
                  value={slide.headline}
                  placeholder={c.splitHeadlinePh}
                  readOnly={!editable}
                  onChange={(v) => update({ headline: v })}
                />
                <div className="sf-split-list">
                  {slide.body_items.map((item, idx) => (
                    <div key={idx} className="sf-split-item sf-item-wrap">
                      <span className="sf-split-bullet" aria-hidden="true" />
                      <AutoText
                        ariaLabel={`${c.bulletPh} ${idx + 1}`}
                        value={item}
                        placeholder={c.bulletPh}
                        readOnly={!editable}
                        onChange={(v) => updateItem(idx, v)}
                      />
                      {editable && (
                        <button
                          type="button"
                          className="sf-inline-del"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeItem(idx);
                          }}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                  {editable && slide.body_items.length < 4 && (
                    <button
                      type="button"
                      className="sf-inline-add"
                      onClick={(e) => {
                        e.stopPropagation();
                        addItem(c.bulletPh);
                      }}
                    >
                      {c.addPoint}
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`sf-visual-frame ${slide.image_data || slide.diagram_code || slide.svg_graphic ? "has-image" : ""} ${glisserImage ? "is-dragging" : ""}`}
                onDragOver={
                  editable
                    ? (e) => {
                        if (!accepteDropImage(e)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setGlisserImage(true);
                      }
                    : undefined
                }
                onDragLeave={editable ? () => setGlisserImage(false) : undefined}
                onDrop={editable ? (e) => traiterDropImage(e, true) : undefined}
                onClick={
                  editable
                    ? (e) => {
                        e.stopPropagation();
                        inputImgRef.current?.click();
                      }
                    : undefined
                }
              >
                {slide.image_data ? (
                  <>
                    <img src={slide.image_data} alt={slide.image_query || slide.headline} />
                    {editable && (
                      <div className="sf-visual-overlay">
                        <button
                          type="button"
                          className="sf-visual-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            inputImgRef.current?.click();
                          }}
                        >
                          {c.changeImage}
                        </button>
                        <button
                          type="button"
                          className="sf-visual-action-btn is-secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            update({ image_data: null });
                          }}
                        >
                          {c.removeImage}
                        </button>
                      </div>
                    )}
                  </>
                ) : slide.diagram_code ? (
                  <>
                    <div
                      className="sf-diagram-stage"
                      dangerouslySetInnerHTML={{ __html: renderMermaidToSvg(slide.diagram_code) }}
                    />
                    {editable && (
                      <div className="sf-visual-overlay">
                        <button
                          type="button"
                          className="sf-visual-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            inputImgRef.current?.click();
                          }}
                        >
                          {c.chooseImage}
                        </button>
                        <button
                          type="button"
                          className="sf-visual-action-btn is-secondary"
                          onClick={(e) => {
                            e.stopPropagation();
                            update({ diagram_code: null });
                          }}
                        >
                          {c.removeImage}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="sf-visual-placeholder">
                    <span className="sf-visual-badge">{c.dropImage}</span>
                    <AutoText
                      className="sf-visual-query"
                      ariaLabel={c.visualHintPh}
                      value={slide.image_query ?? ""}
                      placeholder={c.visualHintPh}
                      readOnly={!editable}
                      onChange={(v) => update({ image_query: v || null })}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== 6. full_bleed_image ==================== */}
          {slide.layout === "full_bleed_image" && (
            <>
              {slide.image_data ? (
                <img className="sf-bleed-bg" src={slide.image_data} alt={slide.image_query || slide.headline} />
              ) : (
                <div className="sf-bleed-fallback" />
              )}
              <div className="sf-bleed-scrim" />

              {editable && (
                <div className="sf-bleed-drop-banner">
                  <button
                    type="button"
                    className="sf-visual-action-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      inputImgRef.current?.click();
                    }}
                  >
                    {glisserImage
                      ? c.dropImage
                      : slide.image_data
                        ? c.changeImage
                        : `+ ${c.fullBleedBtn}`}
                  </button>
                  {slide.image_data && (
                    <button
                      type="button"
                      className="sf-visual-action-btn is-secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        update({ image_data: null });
                      }}
                    >
                      {c.removeImage}
                    </button>
                  )}
                </div>
              )}

              <div className="sf-bleed-content">
                {renderKicker()}
                <AutoText
                  className="sf-headline"
                  ariaLabel={c.fullBleedHeadlinePh}
                  value={slide.headline}
                  placeholder={c.fullBleedHeadlinePh}
                  readOnly={!editable}
                  onChange={(v) => update({ headline: v })}
                />
                {(editable || slide.body_items[0]) && (
                  <div className="sf-bleed-caption">
                    <AutoText
                      ariaLabel={c.fullBleedCaptionPh}
                      value={slide.body_items[0] ?? ""}
                      placeholder={c.fullBleedCaptionPh}
                      readOnly={!editable}
                      onChange={(v) => update({ body_items: v ? [v] : [] })}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* ==================== 7. timeline ==================== */}
          {slide.layout === "timeline" && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.timelineHeadlinePh}
                value={slide.headline}
                placeholder={c.timelineHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              {(() => {
                const etapes =
                  slide.body_items.length > 0
                    ? slide.body_items.slice(0, 5)
                    : lang === "en"
                      ? ["Step 1: Scope", "Step 2: Pilot", "Step 3: Rollout"]
                      : ["Étape 1 : Cadrage", "Étape 2 : Pilote", "Étape 3 : Déploiement"];
                return (
                  <div
                    className="sf-timeline-track"
                    style={{ gridTemplateColumns: `repeat(${etapes.length}, minmax(0, 1fr))` }}
                  >
                    {etapes.map((item, idx) => {
                      const [label, corps] = splitPair(item, c.stepLabel(idx + 1));
                      return (
                        <div key={idx} className="sf-timeline-step sf-item-wrap">
                          <div className="sf-timeline-head">
                            <div className="sf-timeline-node">{idx + 1}</div>
                            {editable && slide.body_items.length > 2 && (
                              <button
                                type="button"
                                className="sf-inline-del"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeItem(idx);
                                }}
                              >
                                ×
                              </button>
                            )}
                          </div>
                          <div className="sf-timeline-card">
                            <AutoText
                              className="sf-timeline-label"
                              ariaLabel={c.stepLabel(idx + 1)}
                              value={label}
                              placeholder={c.stepLabel(idx + 1)}
                              readOnly={!editable}
                              onChange={(v) => updateItem(idx, joinPair(v, corps))}
                            />
                            <AutoText
                              className="sf-timeline-text"
                              ariaLabel={c.stepTextPh}
                              value={corps}
                              placeholder={c.stepTextPh}
                              readOnly={!editable}
                              onChange={(v) => updateItem(idx, joinPair(label, v))}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              {editable && slide.body_items.length < 5 && (
                <button
                  type="button"
                  className="sf-inline-add"
                  style={{ marginTop: 18 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    addItem(`${c.stepLabel(slide.body_items.length + 1)} : ${c.stepTextPh}`);
                  }}
                >
                  {c.addStep}
                </button>
              )}
            </>
          )}

          {/* ==================== 8. quote ==================== */}
          {slide.layout === "quote" && (
            <>
              {renderKicker()}
              <div className="sf-quote-mark" aria-hidden="true">
                &ldquo;
              </div>
              <div className="sf-quote-body">
                <AutoText
                  ariaLabel={c.quotePh}
                  value={slide.headline}
                  placeholder={c.quotePh}
                  readOnly={!editable}
                  onChange={(v) => update({ headline: v })}
                />
              </div>
              <div className="sf-quote-author">
                <span>&mdash;</span>
                <AutoText
                  ariaLabel={c.quoteAuthorPh}
                  value={slide.body_items[0] ?? ""}
                  placeholder={c.quoteAuthorPh}
                  readOnly={!editable}
                  onChange={(v) => update({ body_items: v ? [v] : [] })}
                />
              </div>
            </>
          )}

          {/* ==================== 9. takeaway ==================== */}
          {slide.layout === "takeaway" && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.takeawayHeadlinePh}
                value={slide.headline}
                placeholder={c.takeawayHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <div className="sf-accent-rule" />
              <div className="sf-takeaway-pills">
                {slide.body_items.map((item, idx) => (
                  <div key={idx} className="sf-takeaway-pill sf-item-wrap">
                    {editable ? (
                      <AutoText
                        ariaLabel={`${c.takeawayItemPh} ${idx + 1}`}
                        className="sf-edit-inline"
                        value={item}
                        placeholder={c.takeawayItemPh}
                        onChange={(v) => updateItem(idx, v)}
                        style={{ width: `min(${Math.max(12, item.length + 2)}ch, 880px)` }}
                      />
                    ) : (
                      <span>{item}</span>
                    )}
                    {editable && (
                      <button
                        type="button"
                        className="sf-inline-del"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeItem(idx);
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {editable && slide.body_items.length < 3 && (
                  <button
                    type="button"
                    className="sf-inline-add"
                    onClick={(e) => {
                      e.stopPropagation();
                      addItem(c.takeawayItemPh);
                    }}
                  >
                    {c.addAction}
                  </button>
                )}
              </div>
            </>
          )}

          {/* ==================== 10. scale_bars ==================== */}
          {slide.layout === "scale_bars" && (() => {
            const rows: ChartDataItem[] = (slide.chart_data ?? []).slice(0, 6);
            const maxVal = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
            return (
              <>
                {renderKicker()}
                <AutoText
                  className="sf-headline"
                  ariaLabel={c.scaleHeadlinePh}
                  value={slide.headline}
                  placeholder={c.scaleHeadlinePh}
                  readOnly={!editable}
                  onChange={(v) => update({ headline: v })}
                />
                {rows.length === 0 && <PasDeDonnees />}
                <div className="sf-bars-list">
                  {rows.map((row, idx) => {
                    const pct = Math.max(4, Math.min(100, (Math.abs(row.value) / maxVal) * 100));
                    return (
                      <div key={idx} {...propsChiffre(cleDonnee(idx))} className={`sf-bar-row ${row.highlight ? "is-highlight" : ""}`}>
                        <div className="sf-bar-meta">
                          <span className="sf-bar-label">{row.label}</span>
                          <span className="sf-bar-value">{row.display_value || String(row.value)}</span>
                        </div>
                        <div className="sf-bar-track">
                          <div className="sf-bar-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}

          {/* ==================== 11. donut_metric ==================== */}
          {slide.layout === "donut_metric" && (() => {
            const pct = Math.max(0, Math.min(100, slide.target_percent ?? 0));
            const r = 124;
            const circ = 2 * Math.PI * r;
            const offset = circ * (1 - pct / 100);
            const statAffiche = slide.stat ?? (slide.target_percent != null ? `${Math.round(pct)} %` : "");
            return (
              <div className="sf-donut-grid">
                <div className="sf-donut-stage" {...propsChiffre(CLE_STAT)}>
                  <svg className="sf-donut-svg" viewBox="0 0 320 320" aria-hidden="true">
                    <circle className="sf-donut-track" cx="160" cy="160" r={r} />
                    <circle
                      className="sf-donut-progress"
                      cx="160"
                      cy="160"
                      r={r}
                      strokeDasharray={circ}
                      strokeDashoffset={offset}
                    />
                  </svg>
                  <div className="sf-donut-center">
                    {editable ? (
                      <input
                        type="text"
                        aria-label="Pourcentage affiché"
                        className="sf-edit sf-donut-stat"
                        value={statAffiche}
                        placeholder="—"
                        onClick={ouvrirStat}
                        onChange={(e) => {
                          const txt = e.target.value;
                          const num = parseFloat(txt.replace(",", ".").replace(/[^0-9.-]/g, ""));
                          update({
                            stat: txt || null,
                            ...(Number.isFinite(num) ? { target_percent: Math.max(0, Math.min(100, num)) } : {}),
                          });
                        }}
                      />
                    ) : (
                      <div className="sf-donut-stat">{statAffiche || "—"}</div>
                    )}
                  </div>
                </div>
                <div className="sf-donut-copy">
                  {renderKicker()}
                  <AutoText
                    className="sf-headline"
                    ariaLabel={c.donutHeadlinePh}
                    value={slide.headline}
                    placeholder={c.donutHeadlinePh}
                    readOnly={!editable}
                    onChange={(v) => update({ headline: v })}
                  />
                  <div className="sf-accent-rule" />
                  <div className="sf-split-list">
                    {slide.body_items.map((item, idx) => (
                      <div key={idx} className="sf-split-item sf-item-wrap">
                        <span className="sf-split-bullet" aria-hidden="true" />
                        <AutoText
                          ariaLabel={`Point ${idx + 1}`}
                          value={item}
                          placeholder="Précision"
                          readOnly={!editable}
                          onChange={(v) => updateItem(idx, v)}
                        />
                        {editable && (
                          <button
                            type="button"
                            className="sf-inline-del"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeItem(idx);
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ==================== 12. sparkline_trend ==================== */}
          {slide.layout === "sparkline_trend" && (() => {
            const ptsSource: ChartDataItem[] = (slide.chart_data ?? []).slice(0, 8);
            if (ptsSource.length < 2) {
              return (
                <>
                  {renderKicker()}
                  <AutoText
                    className="sf-headline"
                    ariaLabel={c.sparkHeadlinePh}
                    value={slide.headline}
                    placeholder={c.sparkHeadlinePh}
                    readOnly={!editable}
                    onChange={(v) => update({ headline: v })}
                  />
                  <PasDeDonnees />
                </>
              );
            }
            const w = 1040;
            const h = 310;
            const padL = 58;
            const padR = 58;
            const padT = 52;
            const padB = 42;
            const vals = ptsSource.map((p) => p.value);
            const vMin = Math.min(...vals);
            const vMax = Math.max(...vals);
            const span = vMax - vMin > 1e-6 ? vMax - vMin : Math.abs(vMax) || 1;
            const floorV = vMin - span * 0.12;
            const ceilV = vMax + span * 0.08;
            const rangeV = Math.max(1e-6, ceilV - floorV);
            const hasExplicitHl = ptsSource.some((p) => p.highlight);

            const coords = ptsSource.map((p, idx) => ({
              x: padL + (idx / Math.max(1, ptsSource.length - 1)) * (w - padL - padR),
              y: padT + (1 - (p.value - floorV) / rangeV) * (h - padT - padB),
              label: p.label,
              display_value: p.display_value || String(p.value),
              highlight: p.highlight || (!hasExplicitHl && idx === ptsSource.length - 1),
            }));

            let d = `M ${coords[0].x} ${coords[0].y}`;
            for (let i = 1; i < coords.length; i++) {
              const cx = (coords[i - 1].x + coords[i].x) / 2;
              d += ` C ${cx} ${coords[i - 1].y}, ${cx} ${coords[i].y}, ${coords[i].x} ${coords[i].y}`;
            }
            const baseY = h - padB + 8;
            const areaD = `${d} L ${coords[coords.length - 1].x} ${baseY} L ${coords[0].x} ${baseY} Z`;

            return (
              <>
                {renderKicker()}
                <AutoText
                  className="sf-headline"
                  ariaLabel={c.sparkHeadlinePh}
                  value={slide.headline}
                  placeholder={c.sparkHeadlinePh}
                  readOnly={!editable}
                  onChange={(v) => update({ headline: v })}
                />
                <div className="sf-spark-panel">
                  <svg className="sf-spark-svg" viewBox={`0 0 ${w} ${h}`} aria-label={slide.headline}>
                    <line x1="40" y1="60" x2={w - 40} y2="60" stroke="var(--s-border)" strokeWidth="1.2" strokeDasharray="6 6" />
                    <line x1="40" y1="160" x2={w - 40} y2="160" stroke="var(--s-border)" strokeWidth="1.2" strokeDasharray="6 6" />
                    <line x1="40" y1={baseY} x2={w - 40} y2={baseY} stroke="var(--s-border)" strokeWidth="1.2" strokeDasharray="6 6" />
                    <path d={areaD} fill="var(--s-accent)" opacity="0.14" />
                    <path d={d} fill="none" stroke="var(--s-accent)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                    {coords.map((pt, idx) => (
                      <g key={idx} {...propsChiffre(cleDonnee(idx))}>
                        <rect x={pt.x - 48} y={pt.y - 44} width="96" height={h - pt.y + 46} rx="10" fill="transparent" className="sf-spark-zone" />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={pt.highlight ? 9 : 6}
                          fill={pt.highlight ? "var(--s-accent)" : "var(--s-surface)"}
                          stroke={pt.highlight ? "var(--s-ink)" : "var(--s-accent)"}
                          strokeWidth={pt.highlight ? 3 : 3.5}
                        />
                        <text
                          className="sf-spark-val"
                          x={pt.x}
                          y={pt.y - 18}
                          textAnchor="middle"
                          fill={pt.highlight ? "var(--s-accent)" : "var(--s-ink-muted)"}
                          fontFamily="monospace"
                          fontSize={pt.highlight ? 22 : 20}
                          fontWeight={pt.highlight ? 800 : 700}
                        >
                          {pt.display_value}
                        </text>
                        <text
                          x={pt.x}
                          y={h - 6}
                          textAnchor="middle"
                          fill={pt.highlight ? "var(--s-ink)" : "var(--s-ink-muted)"}
                          fontFamily="inherit"
                          fontSize="19"
                          fontWeight={pt.highlight ? 800 : 600}
                        >
                          {pt.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              </>
            );
          })()}

          {/* ==================== 14 à 17. Comparaisons ==================== */}
          {(LAYOUTS_COMPARAISON as readonly SlideLayout[]).includes(slide.layout) && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.compareHeadlinePh}
                value={slide.headline}
                placeholder={c.compareHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <GraphiqueComparaison slide={slide} propsChiffre={propsChiffre} />
            </>
          )}

          {/* ==================== 18 à 24. Slides de données ==================== */}
          {(LAYOUTS_DONNEES as readonly SlideLayout[]).includes(slide.layout) && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.compareHeadlinePh}
                value={slide.headline}
                placeholder={c.compareHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <GraphiqueDonnees slide={slide} propsChiffre={propsChiffre} />
            </>
          )}

          {/* ==================== 25 à 27. Recommandations ==================== */}
          {estRecommandation(slide.layout) && (
            <Recommandations
              slide={slide}
              editable={editable}
              onItems={(body_items) => update({ body_items })}
              entete={
                <>
                  {renderKicker()}
                  <AutoText
                    className="sf-headline"
                    ariaLabel={t.recommendations.headlinePh}
                    value={slide.headline}
                    placeholder={t.recommendations.headlinePh}
                    readOnly={!editable}
                    onChange={(v) => update({ headline: v })}
                  />
                </>
              }
            />
          )}

          {/* ==================== 13. custom_visual ==================== */}
          {slide.layout === "custom_visual" && (
            <>
              {renderKicker()}
              <AutoText
                className="sf-headline"
                ariaLabel={c.customHeadlinePh}
                value={slide.headline}
                placeholder={c.customHeadlinePh}
                readOnly={!editable}
                onChange={(v) => update({ headline: v })}
              />
              <div className="sf-custom-svg-wrap">
                {slide.custom_svg ? (
                  <div
                    style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
                    dangerouslySetInnerHTML={{ __html: nettoyerSvgClient(slide.custom_svg) }}
                  />
                ) : slide.image_data ? (
                  <img src={slide.image_data} alt={slide.image_prompt || slide.headline} />
                ) : (
                  <div className="sf-visual-placeholder">
                    <span className="sf-visual-badge">{c.customBadge}</span>
                    <p className="sf-visual-query">{slide.image_prompt || c.customHint}</p>
                  </div>
                )}
              </div>
            </>
          )}
          <CalqueVisuels
            visuels={visuels}
            editable={editable}
            actif={visuelActif}
            onActif={onVisuelActif}
            onChange={onVisuels}
          />
          {avecPied && (
            <footer className="sf-slide-footer">
              {imagePied && <img className="sf-slide-footer-logo" src={imagePied} alt="" />}
              {textePied && <span className="sf-slide-footer-text">{textePied}</span>}
            </footer>
          )}
        </section>
      </div>
    </div>
  );
};
