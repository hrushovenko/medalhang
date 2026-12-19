# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root: the domain vocabulary (race, distance, season entry, medal, ...).
- **`docs/decisions/`**: the ADRs. Read the ones that touch the area you're about to work in.
- **`docs/architecture/`**: Mermaid / C4 diagrams. Read the ones for the modules or tables you're touching.

If any of these files don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs`) creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo:

```
/
├── GLOSSARY.md
├── docs/
│   ├── decisions/              ← ADRs: 0001-diagrams-as-code-mermaid.md, ...
│   └── architecture/           ← diagrams
├── apps/
└── packages/
```

## ADR rules in this repo

These override the defaults that come with the skills:

- ADRs live in `docs/decisions/`, not `docs/adr/`, named `NNNN-slug.md` and titled `# ADR NNNN: <title>`.
- An accepted ADR is **never edited or deleted**. When a decision changes, write a new numbered ADR that supersedes it and names the ADR it replaces.
- A change to the architecture (new module, table, external service) also updates the matching diagram in `docs/architecture/`.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR 0003 (runners add and edit races), but worth reopening because…_
