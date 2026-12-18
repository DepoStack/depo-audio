---
name: DepoAudio
description: The desktop app for converting, playing, merging and organizing court recordings. It follows depostack.com's Astryx Stone look, at workspace density.
source: DESIGN.md in the depostack.com repository (DepoStack/depo-stack)
tokens: design/tokens.json (generated to src/styles/tokens.css with npm run tokens)
---

# Design System: DepoAudio

## Overview

DepoAudio follows the site: depostack.com's Astryx Stone look with DepoStack's ink and gold. The rules live in `DESIGN.md` in the depostack.com repository (DepoStack/depo-stack), and this file does not restate them: Stone's cool grey and near-black surfaces, Figtree, Montserrat and Fragment Mono, the AAA text rule, Stone's corner scale and soft shadows, focus rings, and the gold primary's hover and press.

The colors come from `design/tokens.json`. Its `ref.color` values are copied exactly from depo-stack's canonical tokens, and `src/__tests__/brand-tokens.test.js` checks that they still match. To change a color, change depo-stack's tokens first, then copy it here and run `npm run tokens`. Never edit `src/styles/tokens.css` by hand.

What this file adds is how that system works in a small desktop tool that someone keeps open beside a transcript: a narrow sidebar, four tabs, and a file list or a player in the middle.

**Key characteristics:**
- Workspace density: 14px body text, 12px floor.
- Stone's surfaces: a cool grey board with white sheet and paper by day, a near-black board with lifted greys at night. Text stays ink and ink 2; Stone's grey is never text.
- One gold action per view. Gold is a fill or a mark, never text.
- Rounded on Stone's scale: pill buttons, badges, chips and toggles; 8px inputs and small controls; 12px cards, panels, dialogs and menus. Status dots and stepper numbers are round.
- A 1px hairline outlines cards and splits rows; a 1px control line bounds every control. Cards, menus and dialogs lift on Stone's soft shadows.
- A selected item gets an ink border on the quiet fill, not a gold tint.
- DepoAudio is its own brand (see Brand below).

## Direction and dials (Antislop)

Direction is depostack.com's Stone look at workspace density. The three Antislop dials are set for a utility that people use while they work on something else:

| Dial | Setting | Reason |
|---|---|---|
| ENERGY | 1 of 3 (calm) | People open DepoAudio to get a file converted or to listen to one. The file list and the player are the work, and nothing around them should pull the eye. |
| RHYTHM | 1 of 3 (calm) | Lists, settings rows and the player read best on one steady spacing scale and ruled rows. |
| MOTION | 1 of 3 (calm) | Only work in progress and playback move: the spinning status icon, progress, the waveform's playback line and the clock. The interface itself stays still, and `prefers-reduced-motion` stops the loops. |

## Colors

Role names are in `design/tokens.json` under `semantic.light` and `semantic.dark`.

- **Gold** (`primary`, `gold`, `gold-hi`, `gold-press`): the one main action per view (such as Convert or Play) and the top plate of the mark. The text on gold is plum-black (`primary-foreground`) in both themes.
- **Board, card, popover**: Stone's body, surface and card. Board is the page, card is the sidebar and panels, popover is menus and dialogs. By day the card and popover are both white and the board is cool grey (#F0F0F7); at night they step up from a near-black board (#101018, #1B1B21, #25252A).
- **Quiet fill** (`secondary`, `muted`, `accent`, `panel2`): Stone's muted fill (#E2E2E8, #32323A at night), for hovers, tracks and the selected item. Redline text and a control's only boundary stay off it, because the canonical redline (6.99:1 by day, 6.38:1 at night) and control line (about 2.9:1) fall short there; the brand-tokens test names both.
- **Border and input**: `border` is Stone's hairline for card outlines and row rules (#E2E2E8, pale ink at 10.2% at night); `input` is Stone's control line (#848489, #77777C at night), the 1px boundary of every control.
- **Ink and ink 2** (`foreground`, `text2`): text, every drawn line and every icon. Ink 2 is for secondary lines such as file details and hints.
- **Destructive**: errors and delete actions only.
- **Success, warning, blue**: status chips and the engine banner. These three are app-local colors (`ref.local`) that depo-stack does not define, each checked for contrast in both themes.
- **Speaker 1 to 4**: waveform and channel colors in the player and Merge. Never gold or red.

### Shared names
depostack.com names its colours `--ds-*`. DepoAudio keeps its own role names until after the 1.2.0 release, then renames them to the site's names on their own draft PR. Every value matches the site's Stone values in both themes. The one difference in form is the dark hairline: the site paints pale ink at 10.2%, and DepoAudio composites it onto the board as one opaque colour so Tailwind's opacity modifiers still work on it. Radii and shadows already use the site's names (`--ds-radius-*`, `--ds-shadow-low`, `-med`, `-high`).

| DepoAudio role | Site name |
|---|---|
| `background` | `--ds-board` |
| `card` | `--ds-sheet` |
| `popover` | `--ds-paper` |
| `secondary`, `muted` | `--ds-paper-shade` |
| `foreground` | `--ds-ink` |
| `text2`, `muted-foreground` | `--ds-ink-2` |
| `input` | `--ds-rule` |
| `border` | `--ds-hair` |
| `ring` | `--ds-focus` |
| `primary`, `gold` | `--ds-gold` |
| `gold-hi` | `--ds-gold-hover` |
| `gold-press` | `--ds-gold-press` |
| `primary-foreground` | `--ds-on-gold` |
| `destructive` | `--ds-red` |
| `success`, `warning`, `blue`, speakers | app-only, no site name |

### Named rules
**The Gold Is Not Text Rule.** Gold never carries words. Text that sits on gold is plum-black.

**The AAA Rule.** Every text pair reaches 7:1. Two fall short and are named in the brand-tokens test: redline on the quiet fill (so errors never sit on it) and the button label on the pressed gold (6.5:1, AA, only while the button is held). The brand-tokens test checks the rest.

## Typography

**Text:** Figtree 400, 600 and 700. **Titles, buttons and product names:** Montserrat 600 and 700 (the h3, button and wordmark roles). **Mono:** Fragment Mono for timecodes, durations, file sizes, sample rates, hashes and diagnostics. All are bundled in `public/fonts`. Neither Figtree nor Montserrat has a width axis, so no role sets one. No serif face.

Archivo stays bundled for one thing: the DepoStack wordmark in the credit, drawn as depo-stack's `BRAND.md` still describes it (Archivo at 90% width). It moves when depo-stack redraws the wordmark.

Type roles come from depo-stack's `DESIGN.md` at workspace density (`base.type` in the tokens): h3 22px 700, lead 19px, body 14px, small 13px, label 12px 600, button 14px 700, code 13px.

### Named rules
**The Numbers Are Mono Rule.** Timecodes, durations, sizes and other figures someone might compare are mono with tabular figures. Prose about them is Figtree.

## Layout

**Shell:** a sidebar on the left (56px wide with icons only on narrow windows, 192px with labels from Tailwind's `sm` breakpoint up), holding the four tabs (Convert, Player, Library, Merge), the credit and Settings. The work area fills the rest. The top bar is 50px and the bottom bar 56px (`topbar-h`, `bottom-h`).

**Rhythm:** Tailwind's 4px scale. Rows are split by hairlines, not boxed. Content with its own shape (a settings section, a dialog, a menu) is a card.

**Narrow windows:** the sidebar drops to icons. Player and Settings controls keep 44px targets (WCAG 2.5.5).

## Elevation and depth

Stone's three soft shadows and no others (`shadow-low`, `shadow-med`, `shadow-high`, from `base.shadow`): low on cards, medium on menus and popovers, high on dialogs. Tailwind's own shadow steps are switched off, so nothing else can lift. Buttons, rows, notices, settings sections (an inset well on the board) and unavailable or planned work stay flat. Depth is otherwise the board, card and popover steps plus hairlines.

## Shapes

Stone's corner scale (`base.radius`, mapped onto Tailwind's steps in `src/globals.css`): `rounded-sm` is inner (4px, parts inside a control such as menu items and key caps), `rounded-md` and `rounded-lg` are element (8px, inputs, selects, tiles, rows and notices), `rounded-xl` is container (12px, cards, panels, dialogs, menus, the drop zone) and `rounded-2xl` is page (24px). `rounded-full` makes pills: buttons, icon buttons, badges, chips, switches, tab lists and segmented controls. Status dots, stepper numbers and the slider thumb are round. One view never mixes square and rounded corners.

## Components

Controls are the local set in `src/components/ui` (button, badge, card, dialog, confirm dialog, input, label, segmented control, select, switch, tabs, tooltip) styled by the tokens. Shared pieces in `src/components/common` include the status chip, the waveform, the workspace header and the DepoStack mark.

**Astryx:** the DepoStack default UI system is Astryx. DepoAudio does not use it yet. Moving the controls to Astryx would be its own change, after the 1.2.0 release, and only with the owner's yes.

### Buttons
Pills in Montserrat 700. One gold primary per view: gold fill and border, plum-black label, gold hover, then gold press while held. The secondary (default) button is ink on the sheet with the control line; ghost buttons are ink 2 with no fill until hover. Unavailable is drawn in ink 2 with a hidden line, not as faded gold (see the comment in `src/components/ui/button.jsx`). Workspace heights stay (32px default, 44px where the Player and Settings need the target size).

### Status chips
A word, an icon and a color, never a color alone: Waiting, Queued, Processing, Done, Failed, Cancelled.

### Waveform and player
Speaker colors on the board: played bars at full strength, unplayed bars dimmed, and the playback line in the speaker color. Timecodes are mono.

## Brand

DepoAudio is a separate brand from DepoStack (`DECISIONS.md`, 2026-11-24). It shares DepoStack's colors and type so the products feel related. The app and its windows are named DepoAudio.

The DepoStack mark is drawn only from `DepoStackMark.jsx`: never recolored, rotated, skewed or shadowed, and never smaller than 24px.

The app carries one endorsement: "Powered by DepoStack" with the mark at the foot of the sidebar, and "DepoAudio, powered by DepoStack" in Settings > About. The DepoAudio name leads and the credit follows, smaller and in ink 2. The credit is a link to depostack.com and nothing more: no sign-in and no uploads (`DECISIONS.md`, 2026-12-12).

## Do's and Don'ts

### Do:
- Read depo-stack's `DESIGN.md` before UI work, and this file for what is specific to DepoAudio.
- Change colors in depo-stack's tokens first, then copy them into `design/tokens.json` and run `npm run tokens`.
- Put a word next to every status color.
- Keep timecodes and figures in mono.

### Don't:
- Don't use gold for text or tints. Its only border is the primary button's own edge.
- Don't write a radius or a shadow by hand: use Stone's steps and the three shadow utilities.
- Don't put redline text on the quiet fill.
- Don't add a serif face, a second accent color or decorative motion.
- Don't edit `src/styles/tokens.css` by hand.
