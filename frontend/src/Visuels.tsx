import React from "react";
import { useLang } from "./i18n";
import { renderMermaidToSvg } from "./mermaidSvg";

/**
 * Visuel ajouté sur une slide, quelle que soit sa mise en page : une image ou un schéma Mermaid.
 * À droite ou à gauche, le texte se resserre pour lui laisser la place ; « free », il est posé librement.
 * x, y et w sont en % de la slide ; la hauteur suit les proportions du visuel.
 */
export interface Visuel {
  id: string;
  kind: "image" | "diagram";
  src: string;
  code: string;
  alt: string;
  place: "right" | "left" | "free";
  x: number;
  y: number;
  w: number;
}

export const VISUELS_MAX = 6;
const LARGEUR_SLIDE = 1280;
/** Sur un côté, le texte garde toujours au moins la moitié de la slide. */
const LARGEUR_MAX_COTE = 45;
export const LARGEUR_MIN = 8;

const borner = (v: number, mini: number, maxi: number) => Math.max(mini, Math.min(Math.max(mini, maxi), v));
const arrondir = (v: number) => Math.round(v * 10) / 10;

export const nouveauVisuel = (contenu: Partial<Visuel>): Visuel => ({
  id: `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
  kind: "image",
  src: "",
  code: "",
  alt: "",
  place: "right",
  x: 0,
  y: 0,
  w: 34,
  ...contenu,
});

/** Visuels d'un projet ouvert depuis un fichier : ce qui est illisible ou distant est écarté. */
export const visuelsValides = (brut: unknown): Visuel[] =>
  (Array.isArray(brut) ? brut : [])
    .filter((v): v is Partial<Visuel> => Boolean(v) && typeof v === "object")
    .map((v) => {
      const nombre = (n: unknown, defaut: number, maxi: number) =>
        typeof n === "number" && Number.isFinite(n) ? borner(n, 0, maxi) : defaut;
      return nouveauVisuel({
        kind: v.kind === "diagram" ? "diagram" : "image",
        src: typeof v.src === "string" && v.src.startsWith("data:image/") ? v.src : "",
        code: typeof v.code === "string" ? v.code : "",
        alt: typeof v.alt === "string" ? v.alt : "",
        place: v.place === "left" || v.place === "free" ? v.place : "right",
        x: nombre(v.x, 0, 95),
        y: nombre(v.y, 0, 95),
        w: Math.max(LARGEUR_MIN, nombre(v.w, 34, 100)),
      });
    })
    .filter((v) => (v.kind === "diagram" ? v.code : v.src))
    .slice(0, VISUELS_MAX);

export const largeurMaxVisuel = (place: Visuel["place"]) => (place === "free" ? 100 : LARGEUR_MAX_COTE);

/** Change la place d'un visuel en gardant une largeur permise à cet endroit. */
export const placerVisuel = (v: Visuel, place: Visuel["place"]): Visuel => {
  if (place === v.place) return v;
  if (place !== "free") return { ...v, place, w: Math.min(v.w, LARGEUR_MAX_COTE) };
  // Il reste où on le voyait, prêt à être déplacé.
  return { ...v, place, x: arrondir(v.place === "left" ? 4.4 : 95.6 - v.w), y: 20 };
};

export const redimensionnerVisuel = (v: Visuel, w: number): Visuel => {
  const maxi = v.place === "free" ? 100 - v.x : LARGEUR_MAX_COTE;
  return { ...v, w: arrondir(borner(w, LARGEUR_MIN, maxi)) };
};

export const classesVisuels = (visuels: Visuel[]): string =>
  (visuels.some((v) => v.place === "right") ? " sf-visuel-droite" : "") +
  (visuels.some((v) => v.place === "left") ? " sf-visuel-gauche" : "");

/** Largeur prise de chaque côté (marge de 56 px comprise), lue par visuels.css et ajusterTexte.ts. */
export const reservesVisuels = (visuels: Visuel[]): React.CSSProperties => {
  const reserve = (place: Visuel["place"]) => {
    const largeurs = visuels.filter((v) => v.place === place).map((v) => v.w);
    return largeurs.length ? `${((Math.max(...largeurs) * LARGEUR_SLIDE) / 100 + 56).toFixed(1)}px` : undefined;
  };
  return { "--reserve-droite": reserve("right"), "--reserve-gauche": reserve("left") } as React.CSSProperties;
};

const COTE_MAX_IMAGE = 1920;
const POIDS_SANS_REDUCTION = 1.5 * 1024 * 1024;
const POIDS_MAX_IMAGE = 8 * 1024 * 1024;

/** Lit une image et réduit les grandes photos : la présentation reste légère à enregistrer et à exporter. */
export const lireImage = async (
  fichier: File,
  messages: { errType: string; errRead: string; errTooBig: string },
): Promise<string> => {
  if (!fichier.type.startsWith("image/")) throw new Error(messages.errType);
  const source = await new Promise<string>((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result));
    lecteur.onerror = () => reject(new Error(messages.errRead));
    lecteur.readAsDataURL(fichier);
  });
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(messages.errRead));
    image.src = source;
  });
  const cote = Math.max(image.naturalWidth, image.naturalHeight);
  // Un dessin vectoriel ou une image animée perdrait ce qui fait son intérêt.
  const telleQuelle = /svg|gif/.test(fichier.type) || (cote <= COTE_MAX_IMAGE && fichier.size <= POIDS_SANS_REDUCTION);
  if (telleQuelle) {
    if (fichier.size > POIDS_MAX_IMAGE) throw new Error(messages.errTooBig);
    return source;
  }
  const echelle = Math.min(1, COTE_MAX_IMAGE / cote);
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.naturalWidth * echelle);
  toile.height = Math.round(image.naturalHeight * echelle);
  const ctx = toile.getContext("2d");
  if (!ctx) throw new Error(messages.errRead);
  ctx.drawImage(image, 0, 0, toile.width, toile.height);
  // WebP garde la transparence ; un navigateur qui ne sait pas l'écrire rend du PNG.
  const reduite = toile.toDataURL(fichier.type === "image/jpeg" ? "image/jpeg" : "image/webp", 0.88);
  if (reduite.length > POIDS_MAX_IMAGE * 1.4) throw new Error(messages.errTooBig);
  return reduite;
};

/** Les visuels d'une slide ; dans le studio, ils se déplacent et s'agrandissent à la souris ou au clavier. */
export const CalqueVisuels: React.FC<{
  visuels: Visuel[];
  editable: boolean;
  actif: string | null;
  onActif?: (id: string | null) => void;
  onChange?: (visuels: Visuel[], avecHistorique: boolean) => void;
}> = ({ visuels, editable, actif, onActif, onChange }) => {
  const { t } = useLang();
  const [brouillon, setBrouillon] = React.useState<Visuel | null>(null);
  const arreterRef = React.useRef<(() => void) | null>(null);
  React.useEffect(() => () => arreterRef.current?.(), []);
  const modifiable = editable && Boolean(onChange);
  if (visuels.length === 0) return null;

  const affiches = brouillon ? visuels.map((v) => (v.id === brouillon.id ? brouillon : v)) : visuels;
  const enregistrer = (v: Visuel, avecHistorique = true) =>
    onChange?.(visuels.map((autre) => (autre.id === v.id ? v : autre)), avecHistorique);

  /** Glisser le visuel ou sa poignée. Suivi sur la fenêtre : la souris peut sortir du visuel, qui change de parent. */
  const commencer = (e: React.PointerEvent<HTMLElement>, v: Visuel, mode: "deplacer" | "agrandir") => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onActif?.(v.id);
    const boite = e.currentTarget.closest<HTMLElement>(".sf-visuel");
    const slide = boite?.closest<HTMLElement>(".sf-slide");
    if (!boite || !slide) return;
    boite.focus({ preventScroll: true });
    const cadre = slide.getBoundingClientRect();
    const r = boite.getBoundingClientRect();
    const hauteur = (r.height / cadre.height) * 100;
    const depart = { x: e.clientX, y: e.clientY };
    // Déplacé, un visuel rangé sur un côté devient libre, à partir de l'endroit où on le voit.
    const origine: Visuel =
      mode === "agrandir"
        ? v
        : {
            ...v,
            place: "free",
            x: ((r.left - cadre.left) / cadre.width) * 100,
            y: ((r.top - cadre.top) / cadre.height) * 100,
            w: (r.width / cadre.width) * 100,
          };
    let resultat: Visuel | null = null;

    const suivre = (ev: PointerEvent) => {
      // Un simple clic sélectionne : il ne doit pas décrocher un visuel rangé sur un côté.
      if (!resultat && Math.hypot(ev.clientX - depart.x, ev.clientY - depart.y) < 5) return;
      const dx = ((ev.clientX - depart.x) / cadre.width) * 100;
      const dy = ((ev.clientY - depart.y) / cadre.height) * 100;
      if (mode === "deplacer") {
        resultat = {
          ...origine,
          x: arrondir(borner(origine.x + dx, 0, 100 - origine.w)),
          y: arrondir(borner(origine.y + dy, 0, 100 - hauteur)),
          w: arrondir(origine.w),
        };
      } else {
        // Rangé à droite, il est calé sur le bord : sa poignée est à gauche.
        const demande = origine.w + (origine.place === "right" ? -dx : dx);
        const maxi = origine.place === "free" ? (origine.w * (100 - origine.y)) / Math.max(1, hauteur) : 100;
        resultat = redimensionnerVisuel(origine, Math.min(demande, maxi));
      }
      setBrouillon(resultat);
    };
    const arreter = () => {
      window.removeEventListener("pointermove", suivre);
      window.removeEventListener("pointerup", poser);
      window.removeEventListener("pointercancel", arreter);
      arreterRef.current = null;
      setBrouillon(null);
    };
    const poser = () => {
      arreter();
      if (!resultat) return;
      enregistrer(resultat);
      // Le visuel a pu changer de parent : il garde le clavier (flèches, Suppr).
      requestAnimationFrame(() =>
        slide.querySelector<HTMLElement>(`[data-visuel="${v.id}"]`)?.focus({ preventScroll: true }),
      );
    };
    arreterRef.current?.();
    arreterRef.current = arreter;
    window.addEventListener("pointermove", suivre);
    window.addEventListener("pointerup", poser);
    window.addEventListener("pointercancel", arreter);
  };

  const auClavier = (e: React.KeyboardEvent<HTMLElement>, v: Visuel) => {
    const pas = e.shiftKey ? 5 : 1;
    const fleches: Record<string, [number, number]> = {
      ArrowLeft: [-pas, 0],
      ArrowRight: [pas, 0],
      ArrowUp: [0, -pas],
      ArrowDown: [0, pas],
    };
    if (e.key === "Delete" || e.key === "Backspace") {
      onChange?.(visuels.filter((autre) => autre.id !== v.id), true);
      onActif?.(null);
    } else if (e.key === "Escape") {
      arreterRef.current?.();
      onActif?.(null);
    } else if (e.key === "Enter" || e.key === " ") {
      onActif?.(v.id);
    } else if (e.key === "+" || e.key === "-") {
      enregistrer(redimensionnerVisuel(v, v.w + (e.key === "+" ? 2 : -2)), !e.repeat);
    } else if (fleches[e.key] && v.place === "free") {
      const cadre = e.currentTarget.closest(".sf-slide")?.getBoundingClientRect();
      const hauteur = cadre ? (e.currentTarget.getBoundingClientRect().height / cadre.height) * 100 : 0;
      const [dx, dy] = fleches[e.key];
      enregistrer(
        { ...v, x: arrondir(borner(v.x + dx, 0, 100 - v.w)), y: arrondir(borner(v.y + dy, 0, 100 - hauteur)) },
        !e.repeat,
      );
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const rendre = (v: Visuel) => {
    const libre = v.place === "free";
    const estActif = modifiable && actif === v.id;
    const contenu =
      v.kind === "diagram" ? (
        <div className="sf-visuel-schema" dangerouslySetInnerHTML={{ __html: renderMermaidToSvg(v.code) }} />
      ) : (
        <img src={v.src} alt={v.alt} draggable={false} />
      );
    const classe = `sf-visuel ${v.kind === "diagram" ? "est-schema" : ""} ${libre ? "est-libre" : ""}`;
    const style: React.CSSProperties = libre
      ? { left: `${v.x}%`, top: `${v.y}%`, width: `${v.w}%` }
      : { width: (v.w * LARGEUR_SLIDE) / 100 };
    if (!modifiable) {
      return (
        <div key={v.id} className={classe} style={style}>
          {contenu}
        </div>
      );
    }
    return (
      <div
        key={v.id}
        className={`${classe} est-modifiable ${estActif ? "est-actif" : ""} ${brouillon?.id === v.id ? "est-saisi" : ""}`}
        style={style}
        data-visuel={v.id}
        tabIndex={0}
        role="button"
        aria-pressed={estActif}
        aria-label={t.visuals.itemAria(v.alt)}
        title={t.visuals.itemTitle}
        onPointerDown={(e) => commencer(e, v, "deplacer")}
        onKeyDown={(e) => auClavier(e, v)}
      >
        {contenu}
        {estActif && (
          <span
            aria-hidden="true"
            className={`sf-visuel-poignee ${v.place === "right" ? "a-gauche" : "a-droite"}`}
            onPointerDown={(e) => commencer(e, v, "agrandir")}
          />
        )}
      </div>
    );
  };

  // Pendant un déplacement, la colonne d'origine se vide : le texte ne reprend sa place qu'une fois le visuel posé.
  const cote = (place: "right" | "left", classe: string) => {
    const liste = affiches.filter((v) => v.place === place);
    return liste.length > 0 ? <div className={`sf-visuels-colonne ${classe}`}>{liste.map(rendre)}</div> : null;
  };

  return (
    <>
      {cote("right", "cote-droite")}
      {cote("left", "cote-gauche")}
      {affiches.filter((v) => v.place === "free").map(rendre)}
    </>
  );
};
