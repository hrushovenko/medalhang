# MedalHang architecture

This folder describes **how the system works today** and **where we are taking it**. All diagrams are written in [Mermaid](https://mermaid.js.org/): text that GitHub and VS Code render as a picture. A diagram lives next to the code, changes in the same PR as the code, and shows up in `git diff`.

## How to read it

We use the **C4** approach (Simon Brown): the system is shown at several zoom levels, like a map.

| Level | Question | File |
|---|---|---|
| 1. Context | Who uses the system, and which external systems does it talk to? | [01-context.md](01-context.md) |
| 2. Containers | Which separately running parts make up the system (browser app, API, database)? | [02-containers.md](02-containers.md) |
| 3. Components | What is inside the API: plugins, modules, services? | [03-api-components.md](03-api-components.md) |
| Data | Which tables exist and how are they related (ER diagram)? | [04-database.md](04-database.md) |
| Behaviour | What happens step by step during login, a request, a photo upload? | [05-flows.md](05-flows.md) |

We don't draw C4 level 4 (classes, functions): the code itself shows it best.

## Notation

- **Solid border / normal colour** means it already exists in the code.
- **Dashed border, "(planned)" label** means it is not built yet and is described in [ROADMAP.md](../ROADMAP.md).

## Update rule

When a PR changes the architecture (a new table, a new API module, a new external service), the same PR updates the matching diagram. Why we do it this way is explained in [ADR 0001](../decisions/0001-diagrams-as-code-mermaid.md).

## Viewing locally

- GitHub renders Mermaid automatically in `.md` files.
- In VS Code: install the **Markdown Preview Mermaid Support** extension, then `Cmd+Shift+V`.
- Online editor for experiments: https://mermaid.live
