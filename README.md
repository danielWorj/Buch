# Backend RAG pour Étudiant

Backend Flask d'un assistant RAG : ingestion de documents (PDF, DOCX, TXT, PPTX),
Q&A conversationnel ancré dans le contenu, résumés et quiz — le tout organisé
par **groupes thématiques** (matières / cours).

**Version mono-utilisateur** : pas d'authentification ni de comptes. L'application
est destinée à un seul étudiant ; les données sont uniquement rangées par groupe.

Stack : **Flask · SQLite · ChromaDB · Sentence Transformers · Groq (llama-3.3-70b)**.

## Installation

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows : .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # puis renseigner GROQ_API_KEY
```

## Lancement

```bash
python main.py
```

L'API démarre sur `http://localhost:5000`. La base SQLite et le store ChromaDB
sont créés automatiquement dans `storage/` au premier lancement.

> Au tout premier démarrage, le modèle d'embeddings `all-MiniLM-L6-v2` (~90 Mo)
> est téléchargé depuis Hugging Face ; prévoir une connexion internet.

> Si vous aviez lancé une version précédente (avec comptes), supprimez l'ancien
> dossier `storage/` (ou au moins `storage/app.db`) avant de démarrer : le schéma
> a changé (plus de table `users` ni de colonne `user_id`).

## Authentification

Aucune. Toutes les routes `/api/*` sont accessibles directement, sans token ni
en-tête `Authorization`.

## Endpoints

| Méthode | Route | Description |
|---|---|---|
| POST | `/api/groupes` | Créer un groupe |
| GET | `/api/groupes` | Lister les groupes |
| PATCH | `/api/groupes/<id>` | Renommer un groupe |
| DELETE | `/api/groupes/<id>` | Supprimer un groupe |
| POST | `/api/documents/upload` | Uploader un ou plusieurs documents (form-data) |
| GET | `/api/documents?groupe_id=` | Lister les documents d'un groupe |
| GET | `/api/documents/<id>` | Détail d'un document |
| DELETE | `/api/documents/<id>` | Supprimer un document |
| POST | `/api/chat` | Poser une question (RAG) |
| POST | `/api/resume` | Résumer un document (option `format: "pdf"`) |
| POST | `/api/quiz` | Générer un quiz depuis un groupe |
| GET | `/api/historique?groupe_id=` | Historique des conversations |
| GET | `/api/health` | Sonde de disponibilité |

## Structure

```
backend/
├── main.py              # point d'entrée : crée l'app et enregistre les blueprints
├── config.py            # configuration (.env, chemins, chunking, modèles)
├── requirements.txt
├── .env.example
├── services/            # logique métier
│   ├── db.py              # SQLite (connexion, schéma, init)
│   ├── parsing_service.py # extraction de texte (PyMuPDF, docx, pptx)
│   ├── chunking_service.py# découpage sémantique (500-800 tokens, overlap)
│   ├── embedding_service.py # embeddings Sentence Transformers
│   ├── vectorstore_service.py # ChromaDB (filtre par groupe_id)
│   ├── ingestion_service.py # pipeline d'ingestion (thread de fond)
│   ├── llm_service.py     # appels Groq
│   ├── rag_service.py     # retrieval + génération sourcée
│   ├── groupe_service.py  # CRUD groupes
│   ├── document_service.py# upload + cycle de vie des documents
│   ├── resume_service.py  # résumés + export PDF
│   ├── quiz_service.py    # génération de QCM / questions ouvertes
│   └── historique_service.py # persistance des conversations
└── api/                 # blueprints Flask (une route = un fichier)
    ├── groupes_api.py
    ├── documents_api.py
    ├── chat_api.py
    ├── resume_api.py
    ├── quiz_api.py
    └── historique_api.py
```
