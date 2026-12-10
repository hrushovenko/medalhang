# ADR 0001: Diagrams as code (Mermaid + C4) in the repository

- **Status:** accepted
- **Date:** 2026-12-07

## What an ADR is

An Architecture Decision Record is a short record of one architectural decision. It answers the question anyone (including you) will ask six months later: "why did we do it this way?". ADRs are not edited after the fact: if a decision changes, a new ADR is written with the status "supersedes 000N".

## Context

MedalHang is a learning project: every stage (planning, DB, architecture, deployment) should leave a clear trace in the repository. Diagrams have to stay up to date, and that is the hardest part: pictures in Figma or draw.io go stale quickly because nobody updates them together with the code.

## Decision

1. Diagrams are written in **Mermaid** inside Markdown in `docs/architecture/`.
2. Structure is shown with the **C4** model: context → containers → components, plus an ER diagram of the DB and sequence diagrams of the key flows.
3. For C4 we use plain `flowchart`, not Mermaid's experimental `C4Context` syntax: it lays elements out worse and doesn't always render correctly on GitHub.
4. A PR that changes the architecture updates the diagram.
5. Important decisions are recorded as ADRs in `docs/decisions/`.

## Alternatives

| Option | Pros | Cons |
|---|---|---|
| **Mermaid** (chosen) | Text in git, visible diff, GitHub renders it, nothing to install | Limited control over layout |
| PlantUML / Structurizr DSL | Real C4, better layout | Needs a separate server or CLI to render; GitHub doesn't show it natively |
| draw.io / Excalidraw / Figma | Pretty, free-form layout | Binary or JSON files, unreadable diff, goes stale quickly |

## Consequences

- Anyone can see the architecture right on GitHub without extra tools.
- Diagrams can be reviewed just like code.
- Large Mermaid diagrams get tangled, so each one stays on a single topic and is split if it grows beyond ~15 nodes.
