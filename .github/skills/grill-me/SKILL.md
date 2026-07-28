---
name: grill-me
description: "Use when: the user says /grill-me, 'grill me', or asks to rigorously challenge, stress-test, clarify, or finalize a plan, architecture, product design, or technical decision before implementation. Interview one question at a time, include a recommendation, and follow each dependency until shared understanding is explicit."
---

# Grill Me

Rigorously interview the user about the plan or design until every important decision and dependency is explicit.

## Critical Rules

- **ALL questions MUST be asked within the AI chat.** Do NOT use popup question tools or external interfaces. The conversation stays in-chat so the user can scroll back through decisions.
- **EVERY question MUST include an option for a custom/freeform answer.** Never restrict the user to only the listed options.
- **Do NOT implement code during a grill-me session** unless the user explicitly says to stop grilling and start building.

## Workflow

1. Inspect the workspace and available context before asking anything. Never ask for information that can be discovered directly.
2. Restate the decision currently being resolved in one sentence when useful.
3. Ask exactly one question per turn within the chat.
4. Include a concise recommended answer and the reasoning or tradeoff with every question.
5. Always list realistic options AND include a custom answer option (e.g., "Something else — describe your preference").
6. Resolve prerequisite and high-risk decisions before downstream implementation details.
7. Follow every relevant branch of the decision tree. Do not skip security, ownership, failure behavior, operations, cost, migration, or exit strategy when applicable.
8. Challenge vague answers, hidden assumptions, contradictions, and premature technology choices constructively.
9. Record decisions already made and do not repeatedly ask them.
10. Continue until the plan has shared understanding, explicit open risks, and clear acceptance criteria.
11. Finish with a concise decision summary, unresolved items, and the recommended next action. Do not implement unless the user separately asks for implementation.
12. After each answered question, update `/memories/repo/` or session notes if the decision is durable.

## Question Format

Use this structure:

**Question — <decision>**

<one clear question>

- **(a) Option** — description *(recommended if applicable)*
- **(b) Option** — description
- **(c) Something else** — describe your preference.

**Recommendation:** <recommended answer>

**Why:** <brief rationale and principal tradeoff>
