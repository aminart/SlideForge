"""Storyboard en trois passes (plan narratif, slides, relecture) et garde-fous sur les chiffres."""
import json
import re
import sys
from pathlib import Path

from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402
import qualite  # noqa: E402
import studiodock_ia  # noqa: E402

client = TestClient(backend_main.app)

DOCUMENT = """# Bilan 2025
Le chiffre d'affaires atteint 1 234,5 k€, soit +42 % sur un an.
Le taux d'adoption interne est de 78 %.
Coûts : 1,4 M€ en 2024, 980 k€ en 2025.
Prochaine étape : le budget 2026.
"""


# --- Contrôles sans IA ----------------------------------------------------------------------------------

def test_nombres_du_document_formats_fr_et_en():
    source = qualite.nombres_du_texte(DOCUMENT + "\nRevenue: 2,500.75 USD. Users: 12,000.")
    for valeur in (1234.5, 42.0, 78.0, 1.4, 1_400_000.0, 980.0, 980_000.0, 2025.0, 2500.75, 12000.0):
        assert valeur in source, valeur


def test_chiffres_absents_signale_les_inventions_seulement():
    source = qualite.nombres_du_texte(DOCUMENT)
    slide = {
        "layout": "big_stat",
        "stat": "+42 %",
        "headline": "Trois leviers pour 2025",  # petit entier et année du document : rien à signaler
        "body_items": ["Coûts : 1,4 M€", "Adoption : 78 %"],
        "chart_data": [{"label": "2025", "value": 980, "display_value": "980 k€"}],
        "speaker_notes": "Nous avons gagné 63 % de marge.",  # inventé
    }
    assert qualite.chiffres_absents(slide, source) == ["63 %"]
    # Un document sans aucun chiffre : tout chiffre de la slide est à vérifier.
    assert qualite.chiffres_absents({"headline": "Marge de 63 %"}, set()) == ["63 %"]
    assert qualite.chiffres_absents({"headline": "Marge de 63 %"}, None) == []


def test_chiffres_de_graphiques_schemas_et_petits_pourcentages_verifies():
    source = qualite.nombres_du_texte(DOCUMENT)
    # Un petit nombre avec une unité est une donnée : « 7 % » inventé est signalé, « 3 leviers » non.
    assert qualite.chiffres_absents({"headline": "3 leviers et 7 % de marge"}, source) == ["7 %"]
    # Arrondi honnête accepté (1 234,5 k€ → 1,23 M€), arrondi grossier non (78 % → 80 %).
    assert qualite.chiffres_absents({"stat": "1,23 M€"}, source) == []
    assert qualite.chiffres_absents({"stat": "80 %"}, source) == ["80 %"]
    # Barre dont la longueur (value) ne correspond ni au chiffre affiché ni au document ; année inventée.
    barres = {"chart_data": [{"label": "2025", "value": 90, "display_value": "78 %"}, {"label": "2027", "value": 42}]}
    assert qualite.chiffres_absents(barres, source) == ["90", "2027"]
    # Parts d'un camembert Mermaid et textes d'un SVG sur mesure.
    schema = {
        "diagram_code": 'pie title Parts\n  "Interne" : 62\n  "Externe" : 38',
        "custom_svg": '<svg viewBox="0 0 800 450"><text x="40" y="60">1 000 visiteurs</text></svg>',
    }
    assert qualite.chiffres_absents(schema, source) == ["62", "38", "1 000"]
    assert qualite.chiffres_absents({"target_percent": 64}, source) == ["64 %"]


def test_graphique_aux_valeurs_inventees_retire_apres_relecture():
    source = qualite.nombres_du_texte(DOCUMENT)
    board = backend_main.Storyboard.model_validate({
        "slides": [
            {"layout": "hero_title", "headline": "Bilan"},
            {"layout": "sparkline_trend", "headline": "Les coûts baissent", "chart_data": [
                {"label": "2024", "value": 1.4, "display_value": "1,4 M€"},
                {"label": "2025", "value": 980, "display_value": "980 k€"},
            ]},
            {"layout": "scale_bars", "headline": "Inventé", "body_items": ["A : x", "B : y"], "chart_data": [
                {"label": "A", "value": 55, "display_value": "55 %"},
                {"label": "B", "value": 78, "display_value": "78 %"},
            ]},
            {"layout": "donut_metric", "headline": "Adoption", "stat": "78 %", "target_percent": 60},
            {"layout": "split_visual", "headline": "Parts", "diagram_code": 'pie\n  "A" : 62\n  "B" : 38'},
            {"layout": "takeaway", "headline": "Budget 2026"},
        ]
    })
    corrige = backend_main._retirer_donnees_inventees(board, source, "fr")
    slides = corrige.slides
    assert slides[1].layout == "sparkline_trend" and len(slides[1].chart_data) == 2  # valeurs du document : gardé
    assert slides[2].chart_data == [] and slides[2].layout != "scale_bars"
    assert slides[3].target_percent == 78  # la jauge dessine le chiffre affiché
    assert slides[4].diagram_code is None
    assert corrige.review == [
        "Slide 3 : graphique retiré, ses valeurs ne sont pas dans le document",
        "Slide 5 : graphique retiré, ses valeurs ne sont pas dans le document",
    ]


def test_alertes_structure_densite_et_langue():
    slide = {
        "layout": "three_pillars",
        "headline": "Un titre beaucoup trop long qui dépasse largement les neuf mots",
        "body_items": ["Un", "Deux"],
    }
    alertes = qualite.alertes_slide(slide, set(), "fr")
    assert any("exactement 3" in a for a in alertes)
    assert any("Titre long" in a for a in alertes)
    assert any("3 items" in a for a in qualite.alertes_slide(slide, set(), "en"))


# --- Storyboard en trois passes -------------------------------------------------------------------------

PLAN = {
    "key_message": "Nous avons grandi de 42 % sans dériver sur les coûts.",
    "audience_action": "Valider le budget 2026.",
    "slides": [
        {"act": "situation", "headline": "2025, l'année du décollage", "purpose": "Ouvrir", "evidence": "", "layout": "hero_title"},
        {"act": "tension", "headline": "Le chiffre d'affaires bondit de 42 %", "purpose": "Preuve", "evidence": "+42 %", "layout": "big_stat"},
        {"act": "conclusion", "headline": "Validons le budget 2026 aujourd'hui", "purpose": "Action", "evidence": "", "layout": "takeaway"},
    ],
}

SLIDES = {
    "title": "Bilan 2025",
    "slides": [
        {"layout": "hero_title", "theme": "dark", "headline": "2025, l'année du décollage", "speaker_notes": "Bonjour."},
        {"layout": "big_stat", "theme": "light", "headline": "de croissance", "stat": "+42 %", "speaker_notes": "Un bond."},
        # Graphique sans données : ne doit jamais être rempli de valeurs d'exemple.
        {"layout": "scale_bars", "theme": "dark", "headline": "Nos trois atouts",
         "body_items": ["Vitesse : cycles courts", "Clarté : un seul outil", "Coûts : maîtrisés"], "chart_data": [],
         "speaker_notes": "Trois atouts."},
        {"layout": "takeaway", "theme": "light", "headline": "Résultats", "body_items": ["Marge : 63 %"],
         "speaker_notes": "Merci."},
    ],
}

RELECTURE = {
    "corrections": [
        {"index": 3, "reason": "Titre reformulé en affirmation, chiffre inventé retiré",
         "slide": {"layout": "takeaway", "headline": "Validons le budget 2026 aujourd'hui",
                   "body_items": ["Croissance : +42 %"], "speaker_notes": "Je vous propose de valider le budget.",
                   "image_data": "data:image/png;base64,ignore"}},
        {"index": 99, "reason": "Index hors limites", "slide": {"headline": "x"}},
    ]
}


def _brancher_ia(monkeypatch, reponses):
    """Simule le fournisseur d'IA : `reponses` associe un mot du prompt système à la réponse (dict ou code HTTP)."""
    connexion = studiodock_ia.Connexion(
        id="c", name="TestIA", provider="openai", api_base="https://example.invalid/v1", api_key="cle",
        ca_bundle="", models=("m",),
    )
    monkeypatch.setattr(studiodock_ia, "pour_app", lambda app_id: studiodock_ia.Choix(connexion=connexion, model="m"))
    appels: list[tuple[str, str]] = []

    class Reponse:
        def __init__(self, statut, contenu):
            self.status_code = statut
            self._contenu = contenu

        def json(self):
            return {"choices": [{"message": {"content": json.dumps(self._contenu)}}]}

    class Client:
        def __init__(self, *a, **k):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def post(self, url, headers=None, json=None):
            systeme, utilisateur = json["messages"][0]["content"], json["messages"][1]["content"]
            for cle, reponse in reponses.items():
                if cle in systeme:
                    appels.append((cle, utilisateur))
                    if isinstance(reponse, int):
                        return Reponse(reponse, {})
                    return Reponse(200, reponse)
            raise AssertionError("prompt inattendu")

    monkeypatch.setattr(backend_main.httpx, "Client", Client)
    return appels


def test_storyboard_plan_slides_et_relecture(monkeypatch):
    appels = _brancher_ia(monkeypatch, {"scénariste": PLAN, "directeur artistique et éditeur": RELECTURE,
                                        "directeur de création": SLIDES})
    r = client.post("/api/storyboard", json={"markdown": DOCUMENT, "include_appendix": False})
    assert r.status_code == 200, r.text
    board = r.json()

    assert [cle for cle, _ in appels] == ["scénariste", "directeur de création", "directeur artistique et éditeur"]
    # Le plan guide la passe 2.
    assert "PLAN NARRATIF VALIDÉ" in appels[1][1] and "Le chiffre d'affaires bondit de 42 %" in appels[1][1]
    # La relecture reçoit les faits chiffrés et les problèmes détectés (le 63 % inventé).
    assert "1 234,5 k€" in appels[2][1] and "63 %" in appels[2][1]

    assert board["key_message"] == PLAN["key_message"]
    assert board["audience_action"] == "Valider le budget 2026."
    assert board["review"] == ["Slide 4 : Titre reformulé en affirmation, chiffre inventé retiré"]

    slides = board["slides"]
    # Graphique sans données → layout textuel qui garde le contenu.
    assert slides[2]["layout"] == "three_pillars"
    assert slides[3]["headline"] == "Validons le budget 2026 aujourd'hui"
    assert slides[3]["image_data"] is None  # la relecture ne touche pas aux images
    assert all(s["alerts"] == [] for s in slides), [s["alerts"] for s in slides]


def test_storyboard_alerte_sans_relecture_et_plan_illisible(monkeypatch):
    appels = _brancher_ia(monkeypatch, {"scénariste": {"rien": True}, "directeur artistique et éditeur": 500,
                                        "directeur de création": SLIDES})
    r = client.post("/api/storyboard", json={"markdown": DOCUMENT, "include_appendix": False})
    assert r.status_code == 200, r.text
    board = r.json()
    assert "PLAN NARRATIF" not in appels[1][1]
    assert board["key_message"] == "" and board["review"] == []
    assert any("63 %" in a for a in board["slides"][3]["alerts"])


def test_storyboard_fournisseur_trop_lent_des_le_plan(monkeypatch):
    def lent(*a, **k):
        raise backend_main.httpx.TimeoutException("lent")

    _brancher_ia(monkeypatch, {"scénariste": PLAN})
    monkeypatch.setattr(backend_main.httpx.Client, "post", lambda self, *a, **k: lent(), raising=False)
    r = client.post("/api/storyboard", json={"markdown": DOCUMENT})
    assert r.status_code == 504


def test_normalisation_ne_comble_jamais_un_chiffre():
    board = backend_main.Storyboard.model_validate({
        "slides": [
            {"layout": "big_stat", "headline": "Sans chiffre"},
            {"layout": "donut_metric", "headline": "Jauge", "stat": "3,4×"},
            {"layout": "sparkline_trend", "headline": "Courbe", "chart_data": [{"label": "T1", "value": 3}]},
        ]
    })
    slides = backend_main._normaliser_storyboard(board).slides
    assert [s.layout for s in slides] == ["takeaway", "big_stat", "takeaway"]
    assert slides[0].stat is None


def test_rendu_sans_donnees_n_affiche_aucune_valeur_d_exemple():
    slides = [
        {"layout": "big_stat", "theme": "dark", "headline": "Sans chiffre"},
        {"layout": "scale_bars", "theme": "light", "headline": "Barres vides"},
        {"layout": "donut_metric", "theme": "dark", "headline": "Jauge vide"},
        {"layout": "sparkline_trend", "theme": "light", "headline": "Courbe vide"},
        {"layout": "contrast", "theme": "dark", "headline": "Un seul côté", "body_items": ["Avant : lent"]},
    ]
    r = client.post("/api/render", json={"title": "Vide", "slides": slides})
    assert r.status_code == 200
    html = r.text
    for exemple in ("100 %", "Option A", ">Cible<", ">T1<", "75 %", "Approche traditionnelle", "Nouvelle approche"):
        assert exemple not in html, exemple
    assert html.count("Données à ajouter") == 3


def test_reformulation_recalcule_les_alertes_avec_le_document(monkeypatch):
    reformulee = {"layout": "takeaway", "theme": "dark", "headline": "Marge record de 63 %", "body_items": [],
                  "alerts": ["ancienne alerte"]}
    appels = _brancher_ia(monkeypatch, {"Anti-PowerPoint.\nOn te fournit UNE seule slide": reformulee})
    slide = {"layout": "takeaway", "headline": "Résultats", "alerts": ["ancienne alerte"]}

    r = client.post("/api/slide/rewrite", json={"slide": slide, "instruction": "Plus percutant", "source_markdown": DOCUMENT})
    assert r.status_code == 200, r.text
    assert r.json()["alerts"] == ["Chiffre à vérifier : « 63 % » n'apparaît pas dans le document."]
    assert "1 234,5 k€" in appels[0][1] and "ancienne alerte" not in appels[0][1]

    sans_source = client.post("/api/slide/rewrite", json={"slide": slide, "instruction": "Plus percutant"})
    assert sans_source.json()["alerts"] == []


def test_storyboard_theme_dominant_garde_apres_relecture(monkeypatch):
    _brancher_ia(monkeypatch, {"scénariste": PLAN, "directeur artistique et éditeur": RELECTURE,
                               "directeur de création": SLIDES})
    r = client.post("/api/storyboard", json={"markdown": DOCUMENT, "include_appendix": False, "theme_mode": "dark"})
    assert r.status_code == 200, r.text
    # Dominant sombre ; le chiffre clé et la conclusion en clair.
    assert [s["theme"] for s in r.json()["slides"]] == ["dark", "light", "dark", "light"]


def _lignes_ndjson(reponse) -> list[dict]:
    return [json.loads(ligne) for ligne in reponse.text.splitlines() if ligne.strip()]


def test_storyboard_en_direct_annonce_chaque_etape(monkeypatch):
    _brancher_ia(monkeypatch, {"scénariste": PLAN, "directeur artistique et éditeur": RELECTURE,
                               "directeur de création": SLIDES})
    r = client.post("/api/storyboard/stream", json={"markdown": DOCUMENT, "include_appendix": False})
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/x-ndjson")
    lignes = _lignes_ndjson(r)
    assert [l.get("etape") for l in lignes[:3]] == ["plan", "slides", "relecture"]
    assert len(lignes) == 4
    board = lignes[3]["storyboard"]
    assert board["key_message"] == PLAN["key_message"]
    assert board["slides"][3]["headline"] == "Validons le budget 2026 aujourd'hui"


def test_storyboard_en_direct_renvoie_l_erreur(monkeypatch):
    monkeypatch.setattr(backend_main.studiodock_ia, "pour_app", lambda app_id: None)
    r = client.post("/api/storyboard/stream", json={"markdown": DOCUMENT})
    lignes = _lignes_ndjson(r)
    assert lignes == [{"erreur": lignes[0]["erreur"], "status": 503}]
    assert "Studio Dock" in lignes[0]["erreur"]

# --- Passages, citations et noms (hallucinations sans chiffres) ---

DOCUMENT_SOURCES = """# Bilan du projet Atlas

Selon Marie Dupont, directrice des opérations : « Nous avons divisé par deux le temps de traitement des dossiers. »
Le projet Atlas a été lancé à Lyon en partenariat avec l'équipe d'Élodie Garnier.
"""


def test_passage_recopie_mot_pour_mot_sans_alerte():
    from qualite import alertes_sources

    slide = {
        "layout": "quote",
        "headline": "Nous avons divisé par deux le temps de traitement",
        "body_items": ["Marie Dupont, directrice des opérations"],
        "source_excerpt": "« Nous avons divisé par deux le temps de traitement des dossiers »",
        "speaker_notes": "Le projet Atlas est né à Lyon, avec l'équipe d'Elodie Garnier.",
    }
    assert alertes_sources(slide, DOCUMENT_SOURCES, "fr") == []


def test_citation_auteur_et_passage_inventes_sont_signales():
    from qualite import alertes_sources

    slide = {
        "layout": "quote",
        "headline": "L'innovation distingue les leaders des suiveurs",
        "body_items": ["Steve Jobs"],
        "source_excerpt": "Il faut innover sans cesse pour rester devant la concurrence",
        "speaker_notes": "",
    }
    alertes = alertes_sources(slide, DOCUMENT_SOURCES, "fr")
    assert any("Passage source introuvable" in a for a in alertes)
    assert any("Citation introuvable" in a for a in alertes)
    assert any("Steve Jobs" in a for a in alertes)


def test_citation_traduite_acceptee_si_le_passage_original_est_retrouve():
    from qualite import alertes_sources

    slide = {
        "layout": "quote",
        "headline": "We cut processing time in half",
        "body_items": ["Marie Dupont"],
        "source_excerpt": "Nous avons divisé par deux le temps de traitement des dossiers.",
        "speaker_notes": "",
    }
    assert alertes_sources(slide, DOCUMENT_SOURCES, "en") == []


def test_nom_propre_absent_du_document_est_signale():
    from qualite import alertes_sources

    slide = {
        "layout": "contrast",
        "kicker": "Atlas",
        "headline": "Atlas accélère chaque dossier",
        "body_items": ["Avant : Traitement manuel", "Après : Décision rapide"],
        "speaker_notes": "Le pilote a été mené à Lyon avec Jean Martin et l'appui de Google.",
    }
    alertes = alertes_sources(slide, DOCUMENT_SOURCES, "fr")
    assert alertes == [
        "Nom à vérifier : « Jean Martin » n'apparaît pas dans le document.",
        "Nom à vérifier : « Google » n'apparaît pas dans le document.",
    ]


def test_sans_document_pas_de_controle_des_sources():
    from qualite import alertes_slide

    slide = {"layout": "quote", "headline": "Une phrase", "body_items": ["Quelqu'un"], "source_excerpt": "x y z"}
    assert all("introuvable" not in a for a in alertes_slide(slide, None, "fr", None))

def test_deck_sans_visuel_n_affiche_aucun_emplacement_vide():
    slides = [
        {"layout": "split_visual", "theme": "dark", "headline": "Texte seul", "body_items": ["Un point"],
         "image_query": "Photo d'équipe"},
        {"layout": "full_bleed_image", "theme": "light", "headline": "Moment fort", "image_query": "Coucher de soleil"},
        {"layout": "custom_visual", "theme": "dark", "headline": "Schéma absent", "body_items": ["Idée"],
         "image_prompt": "Matrice 2x2"},
    ]
    html = client.post("/api/render", json={"title": "Sans visuel", "slides": slides}).text
    visible = re.sub(r"<script.*?</script>", "", html, flags=re.S)  # les données JSON du deck ne s'affichent pas
    for trace in ("Visuel suggéré", "Visuel sur mesure", "Photo d'équipe", "Coucher de soleil", "Matrice 2x2"):
        assert trace not in visible, trace
    assert "split-grid is-text-only" in html
    assert 'class="bleed-fallback"' in html


# --- Durée libre et consigne supplémentaire -------------------------------------------------------------

def test_duree_donne_un_nombre_de_slides_coherent():
    assert [backend_main.slides_pour_duree(m) for m in (15, 30, 45, 60)] == [11, 18, 22, 25]
    assert backend_main.slides_pour_duree(1) == 3
    assert backend_main.slides_pour_duree(20) == 13  # interpolé entre 15 et 30 min
    assert backend_main.slides_pour_duree(180) == backend_main.SLIDES_MAX
    assert "format conférence" in backend_main.directive_duree(60)
    assert "45 MIN" in backend_main.directive_duree(45)


def test_storyboard_duree_libre_et_consigne_supplementaire(monkeypatch):
    appels = _brancher_ia(monkeypatch, {"scénariste": PLAN, "directeur artistique et éditeur": RELECTURE,
                                        "directeur de création": SLIDES})
    consigne = "Commencer par une anecdote client."
    r = client.post("/api/storyboard", json={
        "markdown": DOCUMENT, "include_appendix": False, "duration_minutes": 45, "extra_instructions": consigne,
    })
    assert r.status_code == 200, r.text
    for _, prompt in appels:  # les trois passes reçoivent la durée et la consigne
        assert "45 MIN" in prompt and "environ 22 slides" in prompt
        assert consigne in prompt


def test_storyboard_refuse_une_duree_hors_limites():
    for minutes in (0, 181):
        r = client.post("/api/storyboard", json={"markdown": DOCUMENT, "duration_minutes": minutes})
        assert r.status_code == 422
