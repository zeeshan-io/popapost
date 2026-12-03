# Sidebar header review

## Selected sidebar with compact mobile refinement

The selected direction is **01 Inline divider** with the reference-style rectangle: the actual masjid logo beside **Masjid Khadijah** and **Publishing workspace**. The product uses only the approved Spark-with-line mark in this header.

The user subsequently said the mobile rectangle/header felt too tall. The latest mobile refinement reduces visual height while retaining both text lines and full touch targets.

[Latest mobile review: before, refined, and 320 px check](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=20-748)

| Specification | Desktop | Latest mobile |
| --- | --- | --- |
| Header | 240 × 84 px | 390 × 56 px; also checked at 320 px |
| Spark mark | 28 × 28 px | 24 × 24 px |
| Tenant rectangle | 163 × 52 px | 152 × 40 px |
| Tenant logo | 28 × 28 px | 20 × 20 px |
| Name | 12 px, 16 px line height | 12 px, 16 px line height |
| Subtitle | 10 px | 10 px, 12 px line height |
| Brand identity area | 208 × 52 px | 193 × 44 px |
| Menu | Mobile only | Existing 64 × 44 px control |

- [Desktop component 17:652](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=17-652)
- [Latest mobile component 20:732](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=20-732)
- Mobile identity component: 20:719. Mobile tenant badge component: 20:713.
- Mobile review image: `sidebar-mobile-compact.png`.
- Original badge-reference review: `sidebar-selected-inline-badge.png`; its 64 px mobile treatment is superseded by this 56 px refinement.

Keep the header's 16 px horizontal padding and 8 px identity gaps. The 40 px visual badge sits inside a 44 px brand-link area. At 320 px, the full Masjid Khadijah name and subtitle remain visible and clear the Menu control. The rectangle keeps its light background, 1 px border and 6 px corners.

Both approved green options remain available, with Verdant shown. Tenant identity is static and existing navigation behavior is preserved. Preserve an accessible Popapost label for the symbol-only brand link.

All inspected compact component/header children fit their bounds, and the final review was visually checked at 390 px and 320 px. No app source, manifests, shared project docs, DB or deployment were edited. The implementation chat owns the responsive update.

## Exploration archive: six symbol-only alternatives

The user requested 5–6 alternatives using only the approved **Popapost Spark mark**, the **Masjid Khadijah logo**, and the **Masjid Khadijah name**. The visible Popapost wordmark is omitted in these six sidebar/mobile-header studies.

[Open the six-layout comparison in Figma](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=14-547)

Review image: `sidebar-symbol-only-six.png`.

| Option | Layout | Desktop header | Review card |
| --- | --- | --- | --- |
| 01 | Inline divider | 240 × 64 px | [Figma](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=14-553) |
| 02 | Stacked left | 240 × 96 px | [Figma](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=14-594) |
| 03 | Paired marks | 240 × 84 px | [Figma](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=14-633) |
| 04 | Workspace badge | 240 × 112 px | [Figma](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=14-673) |
| 05 | Inset row | 240 × 80 px | [Figma](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=14-714) |
| 06 | Centered stack | 240 × 100 px | [Figma](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=14-755) |

Recommendation: **01 Inline divider** for the cleanest and shortest header; **05 Inset row** when a little more tenant grouping is useful. Option 01 has since been selected with the refined tenant badge described above.

All six mobile versions are 390 × 64 px, with the existing 64 × 44 px Menu control. Tenant identity is static; no switcher, chevron, or new navigation behavior is introduced. Mobile adaptations retain the same three identity elements while fitting the available row.

## Editable component IDs

| Option | Desktop component | Mobile component |
| --- | --- | --- |
| 01 | 14:397 | 14:466 |
| 02 | 14:409 | 14:480 |
| 03 | 14:420 | 14:493 |
| 04 | 14:431 | 14:506 |
| 05 | 14:443 | 14:520 |
| 06 | 14:455 | 14:534 |

All reference approved Spark mark component **7:163** and the shared actual tenant-logo component **10:272**. The approved logo geometry is unchanged. Headers use Inter, current semantic colors, 1 px borders, 4 px spacing increments, and the existing navigation context. Verdant is shown; Emerald fits the same dimensions.

For implementation, use the canonical `popapost-mark-{verdant,emerald}.svg` at its 1:1 aspect ratio. Keep a Popapost accessible label for the symbol-only product image/link. The tenant name already labels its adjacent logo. Preserve current navigation behavior.

Scope is sidebar/mobile-header presentation; the approved Spark-with-line brand and both green options remain unchanged. The 240 px width follows the current `w-60` implementation and design brief.

## Previous wordmark studies

Earlier options remain available for comparison:

- [A — Stacked identity](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=10-365): `sidebar-a-stacked.png`
- [B — Compact paired identity](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm?node-id=10-431): `sidebar-b-paired.png`

## Validation and handoff

Visually reviewed all six layouts. Structural checks confirmed that all twelve headers fit their bounds; each contains exactly one approved Spark instance and one tenant-logo instance, zero Popapost wordmark instances, and only the mobile versions add the existing Menu control. The tenant image remains the existing public asset.

No application source, manifests, shared project docs, database or deployment were edited. Final implementation remains with the coordination chat.
