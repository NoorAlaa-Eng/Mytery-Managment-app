# Design System — Mystery Shopper

Mode: **Operate**. The surface is a trusted internal tool for agency staff; familiarity, scanability and precision outrank expression.

## World

Warm paper ground, white work surfaces and a deep forest-green navigation rail. Charcoal ink, hairline warm borders, one system sans, compact data density. No gradients, glass, oversized cards, decorative shadows or ornamental icons. The brief pinned this direction; it is not a generated theme.

## Color

| Token | Value | Job |
| --- | --- | --- |
| `--paper` | `#f4f0e6` | Application ground |
| `--surface` | `#fffdf9` | Panels, tables, controls |
| `--surface-muted` | `#faf7ef` | Table headers, quiet fills |
| `--ink` | `#1f251f` | Primary text |
| `--ink-soft` | `#555d52` | Secondary text and table cells |
| `--ink-faint` | `#646c60` | Metadata, uppercase table headers |
| `--rail` | `#17322a` | Sidebar ground |
| `--accent-strong` | `#234a38` | Primary action, active navigation |
| `--border` | `#ddd5c4` | Panel and table rules |
| `--positive` / tint | `#2f5d45` / `#e4eee7` | Active, approved, completed, paid |
| `--warning` / tint | `#755417` / `#f3ebd6` | Pending, in progress, correction required |
| `--critical` / tint | `#843a2d` / `#f6e7e2` | Cancelled, rejected, failed |
| `--info` / tint | `#395564` / `#e7eef2` | Assigned, submitted |

Semantic status colors appear only in pills and state text; the accent never decorates inactive elements. Focus ring: `#3f7a5c`.

## Typography

One family: `"Segoe UI", "Noto Sans Arabic", Tahoma, system-ui, sans-serif`. Fixed rem scale: 11px metadata, 12px secondary, 13px base, 14px panel titles/body emphasis, 16px section titles, 21px page title (26px at wide widths). No display face, no fluid clamp, no eyebrow labels.

## Space, radius, elevation

4px base spacing scale (`--space-1` … `--space-8`). Page padding 32px (20/24px on narrow screens), panel padding 14–17px, table rows 9–10px vertical. Radius 4–6px. One soft elevation token for panels; no stacked shadows, no hard offset shadows.

## Layout

- 248px sticky sidebar; content max-width 1380px, centered.
- Sidebar collapses to a 72px icon rail at ≤900px and to a horizontal rail at ≤760px.
- Dashboard: “Deadline watch” table beside a narrow pipeline panel (1.8fr / 0.85fr), stacking below 1120px; recent campaigns full width; a factual snapshot line closes the page.
- Tables scroll horizontally rather than crushing columns.

## Components

- **Sidebar:** wordmark, grouped navigation (Work / Directory / Finance / Configure), live database status footer.
- **Page header:** title, plain description, date, ghost Refresh and one primary action.
- **Panels:** border + 6px radius; header carries title, one-line purpose and a numeric meta value.
- **Tables:** muted uppercase headers, 13px cells, 14px strong first column, tabular numerals right-aligned, row hover tint, no zebra striping.
- **Status pill:** tinted surface, matching 1px border, dark semantic text, capitalized underscore labels.
- **Buttons:** 34px height, 4px radius, primary forest fill, ghost white/bordered; disabled at 55% opacity.
- **Empty states:** teach the workflow and link to the next action; never “nothing here”.
- **Loading:** skeleton bars matching the final layout; no centered spinner.
- **Errors:** tinted critical surface, plain recovery instruction, retry button.
- **Prompts/overlays:** none in this milestone.

## Motion

State-only motion: 120–160ms hover/background transitions, 0.9s refresh spin, 1.4s skeleton shimmer. Respects `prefers-reduced-motion`.

## Content

Sentence case, direct operational language. Counts are DB-derived; no fabricated records. Arabic and English values are rendered as data without truncation assumptions.

## Accessibility

4.5:1 minimum for secondary and metadata text on their surfaces, visible 2px focus rings, real anchors/buttons, keyboard-reachable navigation, semantic table headers and `aria-label`s on regions, `aria-busy` during loads, alert role for errors.

## Provenance

Built from the approved brief and `PRODUCT.md`. Visual verification performed at 1366×850 and 1075×777 in the in-app browser.
