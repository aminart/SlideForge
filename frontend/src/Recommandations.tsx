import React from "react";
import "../../backend/templates/recommandations.css";
import { AutoText } from "./AutoText";
import { useLang } from "./i18n";
import type { Slide, SlideLayout } from "./SlideCanvas";

/* Slides de recommandations du studio. Même format et même dessin que backend/recommandations.py et
   backend/templates/recommandations.html, avec la même feuille de style. */

const ELEMENTS_MAX: Partial<Record<SlideLayout, number>> = {
  recommendations: 5,
  key_recommendation: 4,
  finding_action: 4,
};
export const estRecommandation = (layout: SlideLayout): boolean => layout in ELEMENTS_MAX;

interface Element {
  titre: string;
  detail: string;
  repere: string;
}

/** « Titre : détail | Repère » ou « Constat → Action | Repère ». Une seule espace est retirée de chaque côté des
    séparateurs, sinon l'espace qu'on vient de taper disparaîtrait. */
const decouper = (texte: string): Element => {
  const barre = texte.lastIndexOf("|");
  const corps = barre < 0 ? texte : texte.slice(0, barre).replace(/\s$/, "");
  const repere = barre < 0 ? "" : texte.slice(barre + 1).replace(/^\s/, "");
  const coupe = /\s?→\s?/.exec(corps) ?? /\s?:(?:\s|$)/.exec(corps);
  if (!coupe) return { titre: corps, detail: "", repere };
  return { titre: corps.slice(0, coupe.index), detail: corps.slice(coupe.index + coupe[0].length), repere };
};

const assembler = ({ titre, detail, repere }: Element, separateur: ":" | "→"): string =>
  titre + (detail ? ` ${separateur} ${detail}` : "") + (repere ? ` | ${repere}` : "");

interface Props {
  slide: Slide;
  editable: boolean;
  onItems: (items: string[]) => void;
  /** Repère et titre de la slide, dessinés par SlideCanvas. */
  entete: React.ReactNode;
}

export const Recommandations: React.FC<Props> = ({ slide, editable, onItems, entete }) => {
  const { t } = useLang();
  const c = t.recommendations;
  const paires = slide.layout === "finding_action";
  const cle = slide.layout === "key_recommendation";
  const maxi = ELEMENTS_MAX[slide.layout] ?? 5;
  const items = slide.body_items.slice(0, maxi);
  const elements = items.map((texte, idx) => ({ ...decouper(texte), idx })).filter((e) => editable || e.titre.trim() || e.detail.trim());

  const champ = (e: Element & { idx: number }, nom: keyof Element, classe: string, libelle: string) =>
    (editable || e[nom]) && (
      <AutoText
        className={classe}
        ariaLabel={`${libelle} ${e.idx + 1}`}
        value={e[nom]}
        placeholder={editable ? libelle : ""}
        readOnly={!editable}
        onChange={(v) => {
          // Les séparateurs du format ne s'écrivent pas dans un champ : « | » et « → » y couperaient le texte.
          const propre = v.replace(/[|→\n]/g, " ");
          const suivant = { titre: e.titre, detail: e.detail, repere: e.repere, [nom]: propre };
          onItems(slide.body_items.map((x, i) => (i === e.idx ? assembler(suivant, paires ? "→" : ":") : x)));
        }}
      />
    );
  const repere = (e: Element & { idx: number }) => champ(e, "repere", "rc-repere", c.tagPh);
  const supprimer = (idx: number) =>
    editable &&
    items.length > 1 && (
      <button
        type="button"
        className="sf-inline-del"
        aria-label={c.remove(idx + 1)}
        onClick={(ev) => {
          ev.stopPropagation();
          onItems(slide.body_items.filter((_, i) => i !== idx));
        }}
      >
        ×
      </button>
    );

  const contenu = elements.map((e) =>
    paires ? (
      <div key={e.idx} className="rc-paire sf-item-wrap">
        <div className="rc-carte rc-constat">{champ(e, "titre", "rc-detail", c.findingPh)}</div>
        <span className="rc-fleche" aria-hidden="true">
          →
        </span>
        <div className="rc-carte rc-action">
          {champ(e, "detail", "rc-titre", c.actionPh)}
          {repere(e)}
          {supprimer(e.idx)}
        </div>
      </div>
    ) : (
      <div key={e.idx} className="rc-carte sf-item-wrap">
        <span className="rc-num" aria-hidden="true">
          {cle ? "✓" : e.idx + 1}
        </span>
        <div className="rc-corps">
          {champ(e, "titre", "rc-titre", cle ? c.reasonPh : c.actionPh)}
          {champ(e, "detail", "rc-detail", c.detailPh)}
          {cle && e.repere && repere(e)}
        </div>
        {!cle && repere(e)}
        {supprimer(e.idx)}
      </div>
    ),
  );
  const ajouter = editable && items.length < maxi && (
    <button
      type="button"
      className="sf-inline-add"
      onClick={(ev) => {
        ev.stopPropagation();
        onItems([...slide.body_items, ""]);
      }}
    >
      {cle ? c.addReason : c.add}
    </button>
  );

  if (cle) {
    return (
      <div className="rc rc-cle">
        <div className="rc-cle-texte">
          {entete}
          <div className="sf-accent-rule" />
        </div>
        {(contenu.length > 0 || ajouter) && (
          <div className="rc-raisons">
            {contenu}
            {ajouter}
          </div>
        )}
      </div>
    );
  }
  return (
    <>
      {entete}
      <div className={`rc ${paires ? "rc-paires" : "rc-liste"}`}>
        {contenu}
        {ajouter}
      </div>
    </>
  );
};
