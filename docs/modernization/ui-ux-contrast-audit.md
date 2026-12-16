# System-wide UI/UX and contrast audit

Date: 2026-12-16. Scope: the whole Lenormand Intelligence interface, including navigation, reading
flow, card library, learning pages, history, support and shared components.

## 1. One theme, preserved brown identity

Lenormand Intelligence uses **one dark-brown theme only**. No light mode, theme toggle, system
theme detection or theme-switching infrastructure remains (`ThemeToggle` removed; the document root
is statically `class="dark"` for consistent `dark:` variants).

Refined palette (semantic tokens in `app/globals.css`, mapped in `tailwind.config.ts`):

| Token | Value | Purpose |
| --- | --- | --- |
| `--background` | `24 34% 8%` | Warm dark-brown canvas |
| `--card` | `24 28% 12%` | Raised surfaces |
| `--muted` | `25 24% 16%` | Quiet recessed surfaces |
| `--foreground` | `40 30% 94%` | Champagne-ivory body text |
| `--muted-foreground` | `36 18% 74%` | Secondary text |
| `--primary` | `38 52% 69%` | Muted champagne gold accent |
| `--selected` | `33 30% 25%` | Clearly lighter selected surface |
| `--selected-foreground` | `42 34% 96%` | Selected text |
| `--selected-border` | `38 62% 66%` | Selected border / indicator |
| `--success` / `--warning` / `--info` / `--destructive` | semantic HSL | Status colours with dedicated dark foregrounds |

### Measured contrast (WCAG 2.1)

| Pair | Ratio |
| --- | --- |
| foreground / background | 16.28:1 |
| foreground / card | 14.66:1 |
| card-foreground / card | 14.96:1 |
| muted-foreground / card | 9.08:1 |
| muted-foreground / background | 10.09:1 |
| primary-foreground / primary | 9.45:1 |
| selected-foreground / selected | 8.95:1 |
| selected-foreground / selected-muted | 11.63:1 |
| success-foreground / success | 7.75:1 |
| warning-foreground / warning | 8.97:1 |
| destructive-foreground / destructive | 5.86:1 |
| selected-border / card | 8.72:1 |
| primary / background | 9.94:1 |
| success / background | 8.66:1 |
| warning / background | 9.53:1 |
| info / background | 8.02:1 |
| destructive / background | 6.17:1 |

All text pairs exceed WCAG AA (4.5:1); primary body text exceeds AAA. Raw `text-white` on gold and
legacy amber/blue/green/purple status palettes were removed from application markup in favour of
these tokens.

## 2. Selected-state visibility system

Shared semantic classes in `app/globals.css`:

- `.interactive-card` — hover lift, warmer surface, border and shadow.
- `.interactive-card[data-selected="true" | "aria-expanded=true"]` — selected surface, gold border,
  inset left indicator bar and elevation.
- `.segmented` / `.segmented-item` — shared segmented control; selected state uses
  `aria-checked`, `aria-pressed`, `aria-selected` or `data-state=active` with lighter background,
  gold border, bold selected text, elevation and 44px minimum touch height.
- `.focus-ring`, `.status-success`, `.status-warning`, `.status-error`, `.status-info`,
  `.step-number`, `.selection-dot`.

Selection is never colour-only: selected controls also carry strong border/indicator/shadow,
`aria-checked` / `aria-selected` / `aria-pressed` / `aria-current` / `aria-expanded`, and in several
controls a check icon or dot.

### Where selected states were upgraded

| Surface | Selected treatment |
| --- | --- |
| Header desktop + mobile navigation | `aria-current="page"`, selected pill with dot, border and elevated surface |
| Drawing method (Virtual deck / My own cards) | Segmented control with check badge, gold border, selected surface, clear contrast |
| Spread select | Trigger opens to selected style; checked option has check, selected surface and border |
| Reading spread/focus controls | Shared Select primitive on dark card surfaces, checked option and open-state highlight |
| Reading layouts / card dialog | Selected card gets gold ring/offset/border across line, single, Petit and Grand Tableau layouts |
| Sort controls (cards) | Segmented `aria-pressed` buttons with check icon and selected surface |
| Card detail tabs | Selected tab uses lighter surface, gold border, bold text and elevation; visible labels at all sizes |
| Card meanings grid/list | Segmented `aria-pressed` controls with check and selected state |
| Case studies | Expanded case and step rows use `aria-expanded` + selected card treatment |
| Practice readings | Exercise selector buttons and hints/interpretation disclosures expose pressed/expanded selected states |
| History | Expanded saved reading uses selected surface, gold left bar and `aria-expanded` |
| Learning progress | Complete button reflects saved completion with `aria-pressed` and selected state |
| Flashcards | Known / learning cards and statuses use semantic success/warning tokens and badges |
| Grand Tableau | Mobile row jump buttons use segmented selected state; focus significator and card selection are highlighted |
| Support / membership / content pages | Legacy gradients and light-mode amber blocks replaced with theme tokens |

## 3. Interactive state audit

- **Default**: text/background token pairs verified; focusable elements use 44px touch targets where
  appropriate.
- **Hover**: buttons, nav links, cards, chips, selects and tooltip triggers all change background
  and/or border; borders warm toward gold.
- **Selected**: all selectable controls listed above are visibly lighter with gold border/indicator.
- **Focused**: shared `.focus-ring` / ring tokens retained across buttons, inputs, selects, tabs,
  links, dialogs and custom clickable cards; radio/button states remain keyboard operable.
- **Pressed**: primary/outline/ghost buttons use explicit active backgrounds and subtle scale;
  accordion/disclosure triggers expose `aria-expanded`.
- **Disabled**: consistent 45% opacity, disabled cursor/pointer events across buttons, inputs,
  selects, text areas and flashcard controls.
- **Loading**: shared Button `loading` prop has spinner with `aria-hidden`, `aria-busy`; pending
  reading, history, PDF and follow-up states use labelled status regions.
- **Error**: destructive alert/banner uses dark-red tinted surface with light readable text and
  dismiss/focus controls; question validation clears when corrected.
- **Success / warning / info**: shared semantic status surfaces and badges used on progress,
  practice, history, flashcards, forms and reading notices.

## 4. Interaction logic preserved / fixed

- Drawing method selection only changes selection; **Draw the Cards / Enter My Cards** validates and
  advances independently.
- Empty-question validation prevents navigation and clears when edited.
- Back navigation preserves method selection; question text and spread persist going back.
- Grid/list, sort, category, practice exercise, case study, history, progress and flashcard states
  reflect and persist their actual state instead of using static styling.
- Selected cards are reflected in the reading layouts while their detail dialog is open.

## 5. Browser verification (Chromium, real dev server)

- `tests/ui-audit.spec.ts` — **6/6 passed**:
  - 390px mobile: method selection, hover feedback, nav active item, sort buttons, category select,
    text contrast, no overflow.
  - 768px tablet: card detail tabs (ARIA + computed style diff), case study expansion, card meanings
    grid/list selection and overflow.
  - 1440px desktop: practice exercise selection, hints expansion, flashcards flip, saved history
    expansion and active navigation.
  - Key/content/broad route sets verified at **390, 768 and 1440px** for visible `h1` and no
    horizontal overflow.
- Existing `responsive.spec.ts` (8 viewports/tests), smoke flow, draw flow, shared reading and
  method-selection browser tests all continue to pass.

## 6. Automated guards

- `lib/__tests__/design-system.test.ts` (7 tests): token contrast ratios, one-theme enforcement, no
  theme-switching code, presence of shared selection state classes across primitives and controls,
  and absence of legacy raw palette classes.
- Full Vitest suite: **434/434 passed** across 41 files.
- `bun run tsc --noEmit`: clean. `bun run lint`: 0 errors (Tailwind class-order warnings only).
- Production build verified with `NEXT_DIST_DIR=.next-verify bun run build`.

## 7. Remaining notes

- The application intentionally stays on the single dark-brown theme; no additional theme variants
  are provided or planned.
- Contrast tests cover semantic token pairs and live browser samples for selected controls and body
  text; any future token change should update `lib/__tests__/design-system.test.ts` and this report.
