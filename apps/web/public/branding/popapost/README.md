# Popapost brand assets

**Selected design: Spark with the line.** The user selected this direction after reviewing Lift and Spark.

## Editable Figma source

- [Spark mark component](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm/Popapost-Two-square-Brand?node-id=7-163)
- [Spark wordmark component](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm/Popapost-Two-square-Brand?node-id=7-175)
- [Both shortlisted designs and colors](https://www.figma.com/design/wVQ5ECbTmyft6ywaxjmTEm/Popapost-Two-square-Brand?node-id=7-182)

The saved Figma source uses editable tilted squares, a boolean subtraction for the message line, and live wordmark text. Spark with the line is the final choice; earlier Lift recommendations on exploration sheets are superseded. The latest approval-label update could not be verified because Figma stopped responding.

## Palette

Keep both greens as UI color options:

| Color | Hex |
| --- | --- |
| Verdant | `#15803d` |
| Emerald | `#047857` |
| Wordmark ink | `#111311` |
| White | `#ffffff` |

The unqualified asset filenames use Verdant, the current product default. Explicit filenames are available for both greens.

## Integration assets

| Asset | Verdant | Emerald |
| --- | --- | --- |
| Mark only | `popapost-mark-verdant.svg` | `popapost-mark-emerald.svg` |
| Mark and wordmark | `popapost-lockup-verdant.svg` | `popapost-lockup-emerald.svg` |

Default aliases: `popapost-mark.svg` and `popapost-lockup.svg`.

Marks use a 64 × 64 viewBox; lockups use a 285 × 64 viewBox. All backgrounds and message-line cutouts are transparent. SVG wordmarks use outlines for consistent rendering without a font dependency. The Figma wordmark remains editable Inter Semi Bold.

Preserve the tilt, square proportions, line placement, spacing, and asset aspect ratio. The source mark uses a 34-unit larger square tilted 12° and a 16-unit smaller square tilted in the opposite direction. The 18 × 4-unit message line sits above center and follows the larger square's tilt.

Use the mark at 16 px or larger. Give it at least one small-square width of clear space outside its visible shapes. Keep the product spelling **Popapost**. Organization names, logos, and tenant themes remain separate from this reusable product identity.

## Review references

`single-line-comparison.png` shows the final Spark direction on its bottom row in both greens. The earlier six-option sheet, three-green comparison, and numbered SVG explorations remain available for reference; use the canonical filenames above for integration.

## Handoff status

The selected direction and both color options are ready for the integration chat. This design task did not modify application source, manifests, shared project docs, databases, Docker, migrations, or production.

Validation: the saved Figma revisions were visually checked at large, sidebar, and 16/24/32 px sizes. The canonical SVGs match the selected Spark geometry, have transparent line cutouts and outlined wordmarks, and pass XML and dependency checks.
