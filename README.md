[README.md](https://github.com/user-attachments/files/36071978/README.md)
# BriefReady

**Evidence-Linked Scope Auditor: turn a vague client request into a clear, verified brief.**

🔗 **Live demo:** [brief-ready-green.vercel.app](https://brief-ready-green.vercel.app)

---

## The problem

Freelancers, agencies and product teams get requests like:

> *"Need a simple, modern booking portal ASAP, should be fast and easy to manage."*

Words like *simple*, *modern* and *ASAP* mean different things to the client and the builder. Key decisions (budget, deadline, who signs off, hosting, payments) are never mentioned. Generic AI tools make this worse: they fill the gaps with confident guesses that look like agreed facts.

According to PMI's *Pulse of the Profession*, **37%** of organisations cite inaccurate requirements gathering as a primary cause of project failure, and **52%** of projects experience scope creep.

## What BriefReady does

Paste a client's email, Slack thread or WhatsApp message. BriefReady:

- **Labels every point** as ✓ **Confirmed**, ? **Needs clarifying** or – **Not mentioned**.
- **Proves every point** with the client's exact words, highlighted in the original message.
- **Flags vague words** (ASAP, modern, simple…) and explains why each is risky.
- **Maps 16 standard decisions** every project needs (budget, deadline, sign-off, scope, platform, login, payments, hosting, legal…) on a scope map.
- **Builds an editable brief and checklist** from confirmed points only. Everything else stays *To be confirmed*.
- **Writes the questions to send back**, sorted by importance, ready to copy for email, Slack or WhatsApp.
- **Scores readiness to quote** from 0 to 100, and says in plain words what's still blocking a quote.
- **Re-checks when the client replies.** Paste the reply and watch the score update.

### The core promise

> The AI may read the message, but **only facts verified by code can enter the brief.**

The AI can't invent a deadline, feature or budget: every quote it gives is checked character by character against the original text. Claims that don't match are removed and shown in a **"Removed by the fact-check"** section.

---

## How it works: a 3-stage grounded pipeline

```
Raw message ──► 1. Pre-scan (code) ──► 2. Extraction (LLM) ──► 3. Verify & assemble (code) ──► Brief, questions, score
```

| Stage | Runs as | What it does |
|---|---|---|
| **1. Pre-scan** | Code | A lexicon and regex pass finds vague terms, dates and amounts, with exact positions. |
| **2. Extraction** | LLM (Gemini or OpenAI) | Returns strict JSON validated by Zod: deliverables, features, constraints, dates, responsibilities, vague terms and questions, each with a supporting quote. |
| **3. Verify & assemble** | Code, pure and deterministic | Checks every quote against the original text, rejects fabrications, downgrades vague or date-less "confirmations", fills in every unmentioned standard decision, and builds the brief, checklist, questions and readiness score. |

Stage 3 has no network calls, no randomness and no clock: the same input always gives the same output.

---

## Tech stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend:** Next.js Route Handler (`/api/audit`), Zod schema validation
- **AI:** structured-output LLM (Gemini or OpenAI), wrapped in our own TypeScript pre-scan and verification
- **Storage:** browser localStorage only (no accounts, no server database)
- **Deployment:** Vercel

---

## Getting started

### Requirements
- Node.js 20.6 or newer
- A Gemini (or OpenAI) API key

### 1. Install
```bash
git clone https://github.com/srikruthi-tech/BriefReady.git
cd BriefReady
npm install
```

### 2. Add your API key
Create a file called `.env.local` in the project folder:
```bash
LLM_PROVIDER=gemini          # or: openai
LLM_API_KEY=your-api-key
LLM_MODEL=gemini-2.5-flash   # any model your key supports
```
`.env.local` is in `.gitignore`, so it's never committed. Without a key the app still runs in **scanner-only mode** and says so on screen.

### 3. Run
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000), pick an example and click **Check this request**.

### Useful scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app in development mode |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Run the full test suite (no API key needed) |
| `npm run try` | Run the whole pipeline on one sample message, using your API key |
| `npm run hard` | Run 23 hard real-world cases against the live model and write a report |
| `npm run stress` | Stress-test the Stage 1 pre-scan |
| `npm run typecheck` | TypeScript type check |

---

## Project structure

```
app/
  page.tsx                  Main page
  api/audit/route.ts        POST /api/audit (server only, keeps the API key private)
  api/audit/handler.ts      Validation, PII masking, pipeline, plain-language errors
components/                 UI: summary card, conversation thread, scope map, brief, questions
lib/                        Labels, sessions, storage, highlighting, copy/export formats, samples
prescan.ts, lexicon.ts      Stage 1: vague-term, date and money scanner
schemas.ts, prompt.ts,
extract.ts, providers.ts    Stage 2: prompt, Zod schema, retries, Gemini/OpenAI clients
stage3/                     Stage 3: quote verification, downgrades, decisions, brief, questions, score
pipeline.ts, pii.ts         Stage 1 → 2 → 3 in one call; email/phone masking
hardcases/                  23 hard cases and a scorer for testing the live model
tests/, stage3/tests/       Automated tests
```

---

## Testing

- **177 automated tests** with Node's built-in test runner, covering:
  - quote verification (case, spacing, curly quotes, Unicode, partial words);
  - fabricated quotes and prompt injection;
  - automatic downgrades and readiness scoring;
  - privacy masking;
  - the API handler and UI helpers.
- **Brief purity test:** proves that no unconfirmed, rejected or AI-only text can appear in the brief.
- **Hard-case suite** (`npm run hard`): 23 difficult messages run against the real model, including negations, hedging, contradictions, Hindi, Hinglish, typos, long email threads, injection attempts and requests with nothing to extract.

---

## Responsible design

- **Human in the loop:** BriefReady supports decisions; it doesn't make them. A person reviews every point, can **Mark confirmed** what was agreed on a call (shown as *confirmed by you*), and edits the brief before anything is sent.
- **No invented commitments:** every confirmed point is backed by a verified quote, and anything else stays *To be confirmed*.
- **Privacy:** no accounts and no server database. Briefs stay in your browser, and **Clear all saved data** removes them.
- **PII masking:** email addresses and phone numbers are hidden from the AI by default and restored before verification. Names and addresses are not hidden.
- **Security:** API keys stay on the server, and inputs are length-limited and schema-validated.

---

## Roadmap: Round 3

| Feature | What it adds |
|---|---|
| **1. Capture: browser extension** | A side panel in Gmail and WhatsApp Web that audits a client message where it arrives, using only the client's own words as evidence. |
| **2. Clarify: client answer link** | Questions become a private, no-login page. Answers return as a new verified round, and the client can approve the brief, creating a timestamped agreed version. |
| **3. Protect: scope-creep alarm** | After approval, every new client request is flagged as *in scope*, *new request* or *conflict*, with quotes from both sides and a drafted change-request note. |

---

## Team

- **M. Sri Kruthi:** Tech Lead, Backend and AI Pipeline
- **A. Ranvitha:** Frontend, Product/UX and Testing
