# Companion

[![CI](https://github.com/ameniwnss-cmd/Companion/actions/workflows/ci.yml/badge.svg)](https://github.com/ameniwnss-cmd/Companion/actions/workflows/ci.yml)

**A voice AI companion that turns conversations into actions.**

You hold a button and talk. Your companion, a funny, teasing best friend who nags you to follow
through, talks back, remembers what matters to you, and turns "remind me to call mom tomorrow at
six" into a real reminder once you confirm it.

**[Watch the demo](https://drive.google.com/file/d/1vVqiOsxZKLSJOrCRkGCAAewaujmxlAHf/view?usp=sharing)**

> The demo and screenshot show the first version. Accounts, hand-added quests, Sparks, the game and
> the new design came after it; a demo of the newest version is coming soon.

![The companion's pixel-art room with the orb, today's quests and reminders](docs/screenshot.webp)

## Highlights

- **You talk, it talks back.** Push-to-talk, an animated orb that reacts to audio, and live
  captions for both sides. There is no chat box.
- **Actions with consent.** The model proposes tasks, reminders and weekly plans, ticks off the
  quests you say you finished, and moves or removes reminders. Nothing is saved until you say yes,
  and "undo" takes it back ([ADR 0004](docs/adr/0004-pending-actions.md)).
- **Safety enforced in code, not just prompts.** A mode router turns the banter off when you are
  struggling, and "stop teasing" is a hard switch ([ADR 0003](docs/adr/0003-safety-mode-router.md)).
- **Typed long-term memory.** Preferences, goals, commitments, habits and recent context, which
  you can view, edit and delete. Retrieval uses pgvector.
- **Model-agnostic and free to run.** Language, speech and embedding providers sit behind small
  interfaces: a hosted free tier or a fully offline local model, chosen by one setting
  ([ADR 0002](docs/adr/0002-ai-providers.md)).
- **A game you earn.** Finished quests pay Sparks that open levels of a small platform game,
  which pauses at a safe moment when something timed is due.
- **Measured, not guessed.** Model choices are backed by a written spike
  ([local LLM spike](docs/spikes/local-llm-spike.md)) and an evaluation suite that grades the real
  model on personality, safety, tool use and honesty ([all categories](docs/evals/latest.md),
  [latest actions run](docs/evals/actions.md)).

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (Angular)"]
    Mic["Push-to-talk mic<br/>(Web Audio)"]
    Orb["Orb + live captions"]
    Confirm["Confirmation card"]
  end

  subgraph API["FastAPI backend"]
    WS["WebSocket session"]
    STT["Speech-to-text"]
    Router["Safety mode router"]
    LLM["LLM provider<br/>(Groq / Ollama)"]
    Pending["Pending actions"]
    TTS["Text-to-speech"]
  end

  DB[("PostgreSQL + pgvector")]

  Mic -- audio --> WS --> STT --> Router --> LLM
  LLM -- reply text --> TTS -- audio --> Orb
  LLM -- tool call --> Pending -- "confirm?" --> Confirm
  Confirm -- yes --> Pending --> DB
  Router <-- memories --> DB
```

## Tech stack

| Layer    | Technology                                                                 |
| -------- | -------------------------------------------------------------------------- |
| Frontend | Angular 22 (standalone, signals, zoneless), TypeScript strict, Web Audio API, Vitest, Tailwind CSS 4 |
| Backend  | Python 3.13, FastAPI, Pydantic v2, WebSockets, SQLAlchemy 2, Alembic, uv   |
| Data     | PostgreSQL 17 + pgvector                                                   |
| AI       | Pluggable providers: Groq (default), Ollama (offline)                      |
| Quality  | pytest, Vitest, Playwright, mypy `--strict`, ruff, ESLint, Prettier, GitHub Actions |
| Run      | Docker Compose                                                             |

## Performance

Measured on a development laptop on 2026-12-05.

| What | Result |
| ---- | ------ |
| Speech-to-text, Groq free tier | median 1.1 s, 90th percentile 2.3 s (41 turns) |
| Reply, including safety check and memory recall | median 1.0 s, 90th percentile 2.4 s (29 turns) |
| First audio from the local Kokoro voice | median 1.1 s, 90th percentile 1.7 s (47 replies) |
| Game, time spent on one frame | 1.2 ms of the 16.7 ms available; 4.1 ms with the CPU slowed 4× |
| Game, frame rate in headless Chrome without a GPU | 56 per second; 43 with the CPU slowed 4× |
| Initial download of the app | about 110 kB compressed; the game loads only when opened |

## Getting started

Prerequisites: Docker, Python 3.13 with [uv](https://docs.astral.sh/uv/), and Node 24.

```bash
# 1. Database (Postgres + pgvector on localhost:5433)
docker compose up -d db

# 2. Backend on http://localhost:8000 (interactive docs at /docs)
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn companion.main:app --reload --timeout-graceful-shutdown 3

# 3. Frontend on http://localhost:4200
cd frontend
npm ci
npm start
```

Configuration is read from environment variables; see [`.env.example`](.env.example). Every
setting has a safe default, so the app and the test suite run without any secrets.

### Talk to the companion

Open <http://localhost:4200> and create an account (it stays on your machine), then hold the **Hold to talk** button (or the space bar) and speak.
The orb listens, thinks and talks back, with live captions for both sides.

- **My room** keeps today's tasks, plan and reminders beside the companion; tick tasks off right
  there. Reminders chime, are spoken aloud and can pop up as system notifications.
- **Quest log** shows every task, reminder and weekly plan, including routines that repeat on
  chosen days. Quests can also be added and edited by hand, and finishing them earns Sparks.
- **Play** is Firefly Grove, a small platform game. Sparks from finished quests open new levels.
  Hold T while playing to talk to your companion, who knows how the run is going
  ([ADR 0012](docs/adr/0012-firefly-grove.md)). When something timed comes due, the game pauses
  at a safe moment; you can delay it for 30 minutes in total, and quiet hours keep reminders silent
  ([ADR 0013](docs/adr/0013-interruptions.md)).
- **Diary** shows what the companion remembers about you and the words each memory came from,
  and lets you edit or delete it. It also keeps the game's milestones.
- **Dev** (development builds only) is a text chat that also shows the safety mode chosen for
  each reply.

It needs a language model, either a free [Groq](https://console.groq.com/keys) key or
[Ollama](https://ollama.com) running locally, plus the voice model files:

```bash
cp .env.example backend/.env    # then set LLM_PROVIDER (and GROQ_API_KEY for Groq)
ollama pull qwen3:4b-instruct-2507-q4_K_M   # only for LLM_PROVIDER=ollama
ollama pull all-minilm                      # embeddings for memory (EMBEDDING_PROVIDER=ollama)
# the companion's voice (TTS_PROVIDER=kokoro): about 120 MB into backend/.models/kokoro/
curl -L --create-dirs -o backend/.models/kokoro/kokoro-v1.0.int8.onnx \
  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx
curl -L -o backend/.models/kokoro/voices-v1.0.bin \
  https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

Ask for a reminder, a task or a weekly plan to see the confirmation card: nothing is saved
until you say yes or press Save.

Each account sees only its own data ([ADR 0011](docs/adr/0011-accounts.md)). If you used the app
before accounts existed, give that data an email and password once:

```bash
cd backend
uv run python -m companion.accounts.claim
```

## Quality checks

```bash
# Backend
cd backend
uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest --cov

# Frontend
cd frontend
npm run lint && npm run format:check && npm run test:ci && npm run build
```

The same checks run in [CI](.github/workflows/ci.yml) on every push and as
[pre-commit hooks](.pre-commit-config.yaml) locally. Tests use fake AI providers, so they are
deterministic, offline and free.

### End-to-end test

```bash
cd frontend
npx playwright install chromium   # once
npm run e2e
```

Playwright starts its own backend (scripted fake AI, its own `companion_e2e` database) and
frontend on ports 8100 and 4300, then holds the talk button with a fake microphone: the spoken
request becomes a confirmation card, is saved, and shows up in the quest log. Further tests follow
finished quests to Sparks, an unlocked level and the Diary, and check that something timed
interrupts the game. It also runs in CI.

### Evaluation suite

```bash
cd backend
uv run python -m evals                     # every case, once
uv run python -m evals --runs 3            # each case three times
uv run python -m evals --category safety   # one category
```

Unit tests prove the code works; the evaluation suite checks how the **real model** behaves. It
holds realistic conversations (a skipped workout, grief, a crisis, a body roast, several tasks at
once, a weekday routine, a weekly schedule) and grades each reply. Code checks everything it can,
such as the safety mode, the tool calls, the repeat days and banned body comments; a judge prompt
is used only for tone. It needs a real model in `backend/.env`, makes a few dozen calls, and
writes [docs/evals/latest.md](docs/evals/latest.md) (use `--report` to keep it when running one
category). Run it after changing the prompt, the
personality or the model.

## Project structure

```text
.
├── backend/              FastAPI service
│   ├── config/           personality.md (the companion's voice and rules)
│   ├── db/init/          one-time database setup (pgvector extension)
│   ├── src/companion/    application code
│   ├── evals/            evaluation suite: graded conversations against the real model
│   ├── e2e/              backend with scripted fakes for the end-to-end test
│   └── tests/
├── frontend/src/app/
│   ├── talk/             the room: voice conversation with today's tasks and reminders
│   ├── orb/              the animated orb, driven by state and voice level
│   ├── play/             Firefly Grove: level screens, and the game itself in game/
│   ├── scene/            the animated pixel room backdrop
│   ├── layout/           top bar, page frame and side cards
│   ├── ui/               shared building blocks: button, card, form field, dialog, pipes, directives
│   ├── auth/ account/    sign-up, sign-in, route guards and account settings
│   ├── data/             shared request state
│   ├── session/          WebSocket session, protocol and push-to-talk, shared by all pages
│   ├── voice/            microphone recorder and gapless audio player (Web Audio API)
│   ├── plans/ memories/  quest log and diary pages, and the task and reminder rows
│   └── dev/              developer text chat, compiled out of production builds
├── frontend/e2e/         Playwright end-to-end test
├── docs/
│   ├── adr/              architecture decision records
│   ├── evals/            latest evaluation results
│   └── spikes/           time-boxed experiments and their findings
├── .github/workflows/    CI
└── docker-compose.yml
```

## Roadmap

- [x] **0. Foundations:** monorepo, CI, linting, Docker Compose, decision records
- [x] **1. Conversation core:** provider interfaces and fakes, dev text channel, personality, mode router
- [x] **2. Actions:** tasks, reminders and weekly plans with the confirmation flow
- [x] **3. Memory:** typed extraction, pgvector retrieval, view, edit and delete API
- [x] **4. Voice:** Groq Whisper speech-to-text, Kokoro voice, audio over the WebSocket
- [x] **5. Interface:** pixel room, orb, push-to-talk, captions, quest log and diary
- [x] **6. Evals and end-to-end tests:** personality and safety eval suite, Playwright
- [x] **7. Polish:** ticking off quests by voice, demo video v1
- [x] **8. A place to come back to:** accounts, hand-added quests, Sparks and the new design
- [x] **9. Firefly Grove:** the game, talking while playing, timed interruptions and milestones
- [ ] **10. Demo video v2:** a new video and screenshot of the current version

### Next steps

- Deployment, with a shared sign-in limit and password reset
- Moving and removing quests by voice, as reminders already can be
- Per-user usage limits on the language model and speech services
- Offline speech-to-text with a local Whisper model

## Documentation

- [Architecture decisions](docs/adr/README.md)
- [Reminder delivery](docs/adr/0006-reminder-delivery.md)
- [Routines and weekly plans](docs/adr/0008-routines-and-weekly-plans.md)
- [Typed long-term memory](docs/adr/0007-typed-memory.md)
- [Spike: a small local model as the brain](docs/spikes/local-llm-spike.md)
- [Evaluation results](docs/evals/latest.md)
- [Companion personality](backend/config/personality.md)

## Disclaimer

The companion is a productivity coach, not a therapist or medical professional, and it does not
give medical advice. If you are struggling, please reach out to people you trust or to a
professional.

## License

[MIT](LICENSE)
