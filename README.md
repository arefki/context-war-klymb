# Context War — which five records, or fewer, prove it?

Klymb Vibe Code Hackathon, **Problem 1: Context War**. An agent for a fictional
campus placement office: given a question and up to 30 short records, decide
whether a student qualifies for a drive and cite at most five records.

## Live

- App + API: https://soft-vacherin-490ffe.netlify.app (POST `/api/context-war`)
- Repo: https://github.com/arefki/context-war-klymb

## Live API

```
POST /api/context-war
{ "case_id": "demo-1",
  "question": "Is Asha eligible for the Nexa drive?",
  "documents": [
    { "id": "D1", "text": "Final policy: Nexa requires a CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Draft policy: Nexa requires a CGPA of at least 7.5." },
    { "id": "D3", "text": "Official record: Asha has a 7.2 CGPA." },
    { "id": "D5", "text": "Registrar record: Asha has no active backlogs." } ] }

→ { "case_id": "demo-1", "decision": "eligible", "evidence": ["D1", "D3", "D5"],
    "explanation": "...", "checks": [ ... per-requirement audit trail ... ] }
```

Input is accepted flexibly: `documents` may be an array of `{id, text}` objects,
an array of `"D1: ..."` strings, or an object map `{ "D1": "..." }`.
`case_id`/`caseId`/`id` are all echoed back as `case_id`.

## How it decides

Deterministic engine (`lib/solver.mjs`), no API keys, no external calls:

1. **Authority first.** Every document is classified: final policy / official
   record / correction (high) vs draft policy / chat message / rumour (low).
   A final policy replaces its draft; unofficial messages never prove a fact.
2. **Supersession.** An official correction replaces the earlier record
   (explicit `supersedes D2` or same-attribute correction); dated official
   records resolve by recency. Equal-authority disagreement with no resolver
   is a conflict, not a coin flip.
3. **Requirements vs facts.** Policy clauses become typed requirements
   (CGPA, backlogs, attendance, branch, degree, graduation year, skills,
   placed/disciplinary status, …); records become typed facts about the named
   student only — other students' and other companies' documents are ignored.
4. **Minimal evidence.** One proven disqualifier → `ineligible` citing policy +
   failing record. All requirements proven → `eligible` citing policy + exactly
   the records used. Missing or conflicting proof → `insufficient_info` citing
   the policy and the conflicting records. Evidence is always 1–5 distinct,
   known document IDs.

## Run / test

```
npm test          # node --test, trap-case suite (draft vs final, correction flip,
                  # rumour, conflict, missing evidence, wrong branch/student/company…)
```

Deploy: static UI in `public/`, API as a Netlify Function
(`netlify/functions/context-war.mjs`, redirected from `/api/context-war`).

## Disclosure

Built entirely after kickoff (18 Dec 2026, 21:30 IST problem reveal); nothing
pre-built. Prep before kickoff was scheduling/rules notes only. AI usage is
logged step by step in [PROMPTS.md](PROMPTS.md). All records are fictional;
no personal data, no API keys in this repo.

Deployed solver commit: `94f700ac9ebc6c15cf705c17ae5cd836b05f46ec`
(Saturday hardening, 32/32 tests green); the final Sunday commit only
tidies this README and the PROMPTS.md log. Live verification 20 Dec 2026:
`GET /` 200, official demo → `eligible` with evidence `D1, D3, D5`.
