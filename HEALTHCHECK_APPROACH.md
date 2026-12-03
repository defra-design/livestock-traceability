# Prototype healthcheck: approach

How we score a prototype (for example `mvp-front-office/v7`) out of 10 per metric, with a traffic light, in a way that stays the same from run to run and can be reported to the team.

The skill that does this lives at `.claude/skills/healthcheck/`. Run it with `/healthcheck mvp-front-office/v7`.

---

## The main risk: scores that change between runs

If Claude just reads the code and picks a number out of 10, you'll probably get a 6 one run and an 8 the next on the same code. That breaks the "measurable" part. Most of this design is about avoiding that.

## 1. Let tools count and AI judge

Each metric has two layers:

- **Tool checks (same result every run):** axe-core accessibility scans of the rendered pages (using Playwright), a link crawler starting from the prototype's start page, CSS class checks against govuk-frontend, and a script that checks every `res.redirect()` and `res.render()` in the route files points at something that exists.
- **AI review (needs judgement):** whether GOV.UK Design System patterns are used properly, content and style guide issues, logic bugs in the routes, inconsistencies between pages, and things axe can't catch, like poor link text or a confusing error flow.

The **score is calculated with a fixed rule instead of asking the AI for one.** Start at 10, take off 3 per critical issue, 1 per major and 0.25 per minor, with a floor of 0. Claude finds and classifies the issues, and the rule turns them into a score. Scores then move only when the code changes.

## 2. Traffic lights

- Green 8–10, amber 5–7.9, red 0–4.9.
- **Override:** any critical issue (for example a keyboard trap, or a page you can't get to) makes the metric red whatever its score. Otherwise a single serious problem can hide behind a 7.5.
- Each metric shows a **confidence** level (high when it's mostly tool checks, medium when it's mostly AI judgement).

## 3. Metrics

| Metric | Main source | Notes |
|---|---|---|
| Accessibility | axe + AI review | Builds on `ACCESSIBILITY_AUDIT_PROMPT.txt` |
| Broken links and dead ends | Crawler | Also flags **orphan pages**, which nothing links to |
| Journey and route integrity | Script + AI | Redirects to missing views, session data set but never read (or read but never set) |
| Bugs and logic | AI | Wrong conditionals, undefined variables in templates, branches that can never be reached |
| GOV.UK Frontend usage | Script + AI | Hand-written HTML where a macro exists, `govuk-` classes that don't exist in govuk-frontend 6 |
| Coding standards | Script + AI | Nunjucks hygiene, indentation, inline styles |
| Content and style | AI | Sentence case, plain English, consistent terms (for example "holding" vs "CPH") |
| Consistency | AI | Back links, captions, button wording, heading patterns across pages |
| Security hygiene | Script + AI | Unescaped output via `\| safe`, data leaking between sessions, third-party CDN scripts |
| Maintainability and duplication | Script | Code copied from the previous version, unused variant pages |

Performance is **left out**. It means little in a prototype kit, and including it would weaken the report.

## 4. How strict to be

Prototype code isn't production code. The skill uses one fixed standard: **"Assess as if this prototype will be handed to developers as a reference implementation."** Without a fixed standard, ratings swing depending on how strict the AI decides to be that day.

## 5. How it's packaged

- A **Claude Code skill** in `.claude/skills/healthcheck/`, run with `/healthcheck <prototype path>`.
- A prototype means: `app/views/<path>/**` (excluding `_deprecated`), the route files that reference that path, and the partials it includes.
- Each group of AI-judged metrics runs in its own subagent so one metric's context doesn't bias another's.
- It's **read-only**: it reports issues and never fixes them.
- Every finding must include `file:line` and evidence. The scoring script automatically drops findings whose file or line doesn't exist.

## 6. Output

Two files per run in `healthchecks/<prototype>/`, named with the date and commit hash:

- **JSON** with scores, findings, severities and confidence levels, for tracking trends.
- **Markdown report** for people to read: a summary table of traffic lights, change since the last run, then detail for each metric.

Running v5, v6, v7 and v8 gives a "did quality improve across iterations?" comparison for the team report.

## 7. Measuring the AI part itself

Measure the tool as well as the code:

- **Consistency:** run it 3 times on the same commit and report how much the scores vary. The goal is a variation of less than ±0.5.
- **Precision:** have someone check 20 random findings and record the percentage that were real problems, which gives the false-positive rate.
- **Recall:** deliberately add 10 known bugs to a copy of a prototype (a broken link, a missing label, a bad redirect) and count how many it catches.
- **Efficiency:** record time and cost per run against a manual audit. `ACCESSIBILITY_AUDIT.md` gives a baseline to compare with.

Each run's JSON records duration, the number of findings from tools versus AI, and the number of findings dropped for missing evidence, to support these measurements.

## Suggested rollout

Start with accessibility, broken links and route integrity, since they're the most tool-driven, and check that scores stay steady across repeat runs. Then rely on the AI-judged metrics.
