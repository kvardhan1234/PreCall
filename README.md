# AI Interview Pre-Call App

This app simulates a 3-round student interview process:

1. **Group Discussion (7 min, 10 marks)**
   - Two AI agents discuss a random topic.
   - Each agent has a 30s speaking timer and border status (red/green).
   - Student response is evaluated for relevance/correctness.

2. **Online Assignment (10 min, 10 marks)**
   - Aptitude + technical questions.
   - Technical questions adapt to selected language.
   - 1 minute per question, auto scoring (0.5 mark each, total 10).

3. **HR Interview (6 questions, 10 marks)**
   - Resume upload starts AI interview.
   - 2 common + 4 resume-based questions.
   - 1 minute per question.
   - AI-based feedback + score.

Final report shows per-round scores, total out of 30, strengths, improvement areas, and resume rate out of 100. Report can be downloaded.

## Tech Stack

- Frontend: React (Vite)
- Backend: Node.js + Express
- Database: JSON file (`server/data/db.json`)
- AI API: Grok API (xAI-compatible endpoint)

## Setup

### 1) Backend

```powershell
cd server
copy .env.example .env
```

Set `GROK_API_KEY` in `.env`.

Then run:

```powershell
npm.cmd install
npm.cmd start
```

Backend runs on `http://localhost:4000`.

### 2) Frontend

Open another terminal:

```powershell
cd client
npm.cmd install
npm.cmd run dev
```

Frontend runs on Vite local URL (usually `http://localhost:5173`).

## Notes

- If `GROK_API_KEY` is missing or fails, backend uses fallback question/evaluation logic so the flow still works.
- Resume parsing supports PDF and text-based files.

## Team Collaboration Workflow

For multi-developer work on this repository, follow the standard branch + PR process in:

- [CONTRIBUTING.md](CONTRIBUTING.md)

This includes:

- Daily sync steps (`pull -> branch -> code -> commit -> push -> PR`)
- Branch naming rules
- Merge conflict resolution steps
- Suggested branch strategy (`main`, `dev`, `feature/*`)
