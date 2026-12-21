import React from "react";
import { type Atelier } from "./useAtelier";
import { type ModeleIA } from "../types";

const cle = (connexionId: string, modele: string) => JSON.stringify([connexionId, modele]);

/** Liste « Modèle d'IA » de Préparer : tous les modèles des connexions de Studio Dock, choix gardé par l'app. */
export const ChoixModele: React.FC<{ a: Atelier }> = ({ a }) => {
  const { ia, onChoisirModele, t, setErreur, storyboardEnCours } = a;
  const [enCours, setEnCours] = React.useState(false);
  const modeles = ia?.modeles ?? [];
  if (!ia || modeles.length === 0) return null;

  const groupes: { id: string; nom: string; local: boolean; modeles: ModeleIA[] }[] = [];
  for (const m of modeles) {
    const groupe = groupes.find((g) => g.id === m.connexion_id);
    if (groupe) groupe.modeles.push(m);
    else groupes.push({ id: m.connexion_id, nom: m.connexion, local: m.local, modeles: [m] });
  }
  const valeur = ia.configure && ia.source === "app" && ia.connexion_id && ia.modele ? cle(ia.connexion_id, ia.modele) : "";

  const changer = async (nouvelle: string) => {
    setEnCours(true);
    setErreur(null);
    try {
      if (!nouvelle) {
        await onChoisirModele(null);
      } else {
        const [connexion, modele] = JSON.parse(nouvelle) as [string, string];
        await onChoisirModele({ connexion, modele });
      }
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Could not change the AI model.");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <label htmlFor="modele-ia" className="text-[15px] font-bold text-ink">
        {t.ia.label}
      </label>
      <select
        id="modele-ia"
        className="nn-input"
        aria-describedby="modele-ia-aide"
        value={valeur}
        disabled={enCours || storyboardEnCours}
        onChange={(e) => void changer(e.target.value)}
      >
        {ia.defaut ? (
          <option value="">{t.ia.defaultOption(ia.defaut.modele)}</option>
        ) : (
          !ia.configure && (
            <option value="" disabled>
              {t.ia.placeholder}
            </option>
          )
        )}
        {groupes.map((g) => (
          <optgroup key={g.id} label={g.local ? t.ia.localGroup(g.nom) : g.nom}>
            {g.modeles.map((m) => (
              <option key={m.modele} value={cle(m.connexion_id, m.modele)}>
                {m.modele}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <span id="modele-ia-aide" className="text-[13px] text-ink-subtle">
        {t.ia.help}
      </span>
    </div>
  );
};
