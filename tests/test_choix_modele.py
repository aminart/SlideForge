"""Choix du modèle d'IA dans SlideForge, parmi les connexions de Studio Dock (/api/ia, /api/ia/modele)."""
import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402

client = TestClient(backend_main.app)

CLE = "cle-secrete-ne-jamais-exposer"


def _studiodock(dossier: Path, attribue: dict | None = None) -> None:
    """Écrit un connexions.json de Studio Dock : un service en ligne et des modèles locaux."""
    (dossier / "connexions.json").write_text(
        json.dumps(
            {
                "format": 1,
                "connections": [
                    {
                        "id": "entreprise",
                        "name": "IA de l'entreprise",
                        "provider": "openai",
                        "api_base": "https://ia.example.invalid/v1",
                        "api_key": {"scheme": "clair", "data": "Y2xlLXNlY3JldGUtbmUtamFtYWlzLWV4cG9zZXI="},
                        "models": ["grand-modele", "petit-modele"],
                    },
                    {
                        "id": "poste",
                        "name": "Ollama",
                        "provider": "ollama",
                        "api_base": "http://127.0.0.1:11434/v1",
                        "models": ["local-7b"],
                    },
                ],
                "default": attribue,
                "apps": {},
            }
        ),
        encoding="utf-8",
    )


def _environnement(tmp_path, monkeypatch, attribue: dict | None = None) -> Path:
    ia = tmp_path / "ia"
    ia.mkdir()
    _studiodock(ia, attribue)
    monkeypatch.setenv("STUDIODOCK_IA", str(ia))
    monkeypatch.setenv("SLIDEFORGE_DATA_DIR", str(tmp_path / "donnees"))
    return tmp_path / "donnees" / "reglages.json"


def test_liste_tous_les_modeles_sans_la_cle(tmp_path, monkeypatch):
    _environnement(tmp_path, monkeypatch, {"connection": "entreprise", "model": "grand-modele"})
    r = client.get("/api/ia")
    assert r.status_code == 200
    etat = r.json()
    assert etat["configure"] is True
    assert etat["modele"] == "grand-modele"
    assert etat["source"] == "studiodock"
    assert etat["defaut"] == {"connexion": "IA de l'entreprise", "modele": "grand-modele"}
    assert [(m["connexion_id"], m["modele"], m["local"]) for m in etat["modeles"]] == [
        ("entreprise", "grand-modele", False),
        ("entreprise", "petit-modele", False),
        ("poste", "local-7b", True),
    ]
    assert CLE not in r.text


def test_choisir_un_autre_modele_puis_revenir_au_defaut(tmp_path, monkeypatch):
    reglages = _environnement(tmp_path, monkeypatch, {"connection": "entreprise", "model": "grand-modele"})

    r = client.put("/api/ia/modele", json={"connexion": "poste", "modele": "local-7b"})
    assert r.status_code == 200, r.text
    assert r.json()["modele"] == "local-7b"
    assert r.json()["source"] == "app"
    assert json.loads(reglages.read_text(encoding="utf-8"))["modele_ia"] == {"connexion": "poste", "modele": "local-7b"}
    assert backend_main._choix_ia().model == "local-7b"
    assert CLE not in reglages.read_text(encoding="utf-8")

    r = client.put("/api/ia/modele", json={"connexion": None, "modele": None})
    assert r.status_code == 200
    assert r.json()["modele"] == "grand-modele"
    assert r.json()["source"] == "studiodock"


def test_refuse_un_modele_inconnu(tmp_path, monkeypatch):
    reglages = _environnement(tmp_path, monkeypatch)
    r = client.put("/api/ia/modele", json={"connexion": "entreprise", "modele": "n-existe-pas"})
    assert r.status_code == 422
    assert not reglages.exists()


def test_choix_disparu_de_studio_dock_revient_au_defaut(tmp_path, monkeypatch):
    reglages = _environnement(tmp_path, monkeypatch, {"connection": "entreprise", "model": "petit-modele"})
    reglages.parent.mkdir(parents=True)
    reglages.write_text(json.dumps({"modele_ia": {"connexion": "ancienne", "modele": "x"}}), encoding="utf-8")
    assert backend_main._choix_ia().model == "petit-modele"
    assert client.get("/api/ia").json()["source"] == "studiodock"


def test_choix_possible_sans_modele_attribue_par_studio_dock(tmp_path, monkeypatch):
    """Studio Dock a des connexions mais n'attribue rien à SlideForge : on peut quand même en choisir une."""
    _environnement(tmp_path, monkeypatch, attribue=None)
    etat = client.get("/api/ia").json()
    assert etat["configure"] is False
    assert len(etat["modeles"]) == 3

    r = client.put("/api/ia/modele", json={"connexion": "entreprise", "modele": "petit-modele"})
    assert r.json()["configure"] is True
    assert r.json()["defaut"] is None


def test_la_generation_utilise_le_modele_choisi(tmp_path, monkeypatch):
    _environnement(tmp_path, monkeypatch, {"connection": "entreprise", "model": "grand-modele"})
    client.put("/api/ia/modele", json={"connexion": "poste", "modele": "local-7b"})

    envoyes: list[tuple[str, str]] = []

    class FausseReponse:
        status_code = 200

        def json(self):
            return {"choices": [{"message": {"content": '{"ok": true}'}}]}

    class FauxClient:
        def __init__(self, *a, **k):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def post(self, url, headers=None, json=None):
            envoyes.append((url, json["model"]))
            return FausseReponse()

    monkeypatch.setattr(backend_main.httpx, "Client", FauxClient)
    choix, donnees = backend_main._appeler_ia_json("système", "message")
    assert donnees == {"ok": True}
    assert envoyes == [("http://127.0.0.1:11434/v1/chat/completions", "local-7b")]


def test_reponse_ia_en_flux_est_reconstituee():
    class ReponseFlux:
        status_code = 200
        headers = {"content-type": "text/event-stream; charset=utf-8"}
        text = (
            ": ping\n\n"
            'data: {"choices": [{"delta": {"role": "assistant"}}]}\n\n'
            'data: {"choices": [{"delta": {"content": "{\\"titre\\": "}}]}\n\n'
            'data: {"choices": [{"delta": {"content": "\\"Budget\\"}"}}]}\n\n'
            "data: [DONE]\n\n"
        )

    assert backend_main._extraire_json(backend_main._lire_contenu_reponse(ReponseFlux())) == {"titre": "Budget"}


def test_appel_ia_demande_le_flux_et_un_delai_long():
    assert backend_main.DELAI_IA.read >= 300
    assert backend_main.DELAI_IA.connect <= 30
