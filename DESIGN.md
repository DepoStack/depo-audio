---
name: DepoAudio
description: The desktop app for converting, playing, merging and organizing court recordings. It is drawn with the DepoStack drafting system, at workspace density.
source: DESIGN.md in the depostack.com repository (DepoStack/depo-stack)
tokens: design/tokens.json (generated to src/styles/tokens.css with npm run tokens)
---

# Design System: DepoAudio

## Overview

DepoAudio is drawn with the DepoStack drafting system. The rules live in `DESIGN.md` in the depostack.com repository (DepoStack/depo-stack), and this file does not restate them: the palette and the night board, Archivo and Fragment Mono, the AAA text rule, square corners, flat surfaces, focus rings, and the gold primary's hover and press.

The colors come from `design/tokens.json`. Its `ref.color` values are copied exactly from depo-stack's canonical tokens, and `src/__tests__/brand-tokens.test.js` checks that they still match. To change a color, change depo-stack's tokens first, then copy it here and run `npm run tokens`. Never edit `src/styles/tokens.css` by hand.

What this file adds is how that system works in a small desktop tool that someone keeps open beside a transcript: a narrow sidebar, four tabs, and a file list or a player in the middle.

**Key characteristics:**
- Workspace density: 14px body text, 12px floor.
- One gold action per view. Gold is a fill or a mark, never text.
- Ink lines and ink borders. A selected item gets an ink border on the quiet fill, not a gold tint.
- Square everywhere. Round shapes are kept for status dots and stepper numbers only.
- DepoAudio is its own brand (see Brand below).

## Direction and dials (Antislop)

Direction is the DepoStack drafting system at workspace density. The three Antislop dials are set for a utility that people use while they work on something else:

| Dial | Setting | Reason |
|---|---|---|
| ENERGY | 1 of 3 (calm) | People open DepoAudio to get a file converted or to listen to one. The file list and the player are the work, and nothing around them should pull the eye. |
| RHYTHM | 1 of 3 (calm) | Lists, settings rows and the player read best on one steady spacing scale and ruled rows. |
| MOTION | 1 of 3 (calm) | Only work in progress and playback move: the spinning status icon, progress, the waveform's playback line and the clock. The interface itself stays still, and `prefers-reduced-motion` stops the loops. |

## Colors

Role names are in `design/tokens.json` under `semantic.light` and `semantic.dark`.

- **Gold** (`primary`, `gold`, `gold-hi`, `gold-press`): the one main action per view (such as Convert or Play) and the top plate of the mark. The text on gold is plum-black (`primary-foreground`) in both themes.
- **Board, card, popover**: board is the page, card is the sidebar and panels, popover is menus and dialogs.
- **Ink and ink 2** (`foreground`, `text2`): text, every drawn line and every icon. Ink 2 is for secondary lines such as file details and hints.
- **Destructive**: errors and delete actions only.
- **Success, warning, blue**: status chips and the engine banner. These three are app-local colors (`ref.local`) that depo-stack does not define, each checked for contrast in both themes.
- **Speaker 1 to 4**: waveform and channel colors in the player and Merge. Never gold or red.

### Shared names
depostack.com names its colours `--ds-*`. DepoAudio keeps its own role names until after the 1.2.0 release, then renames them to the site's names on their own draft PR. Every value already matches the site's except the quiet fill in dark mode.

| DepoAudio role | Site name |
|---|---|
| `background` | `--ds-board` |
| `card` | `--ds-sheet` |
| `popover` | `--ds-paper` |
| `secondary`, `muted` | `--ds-paper-shade` (dark mode differs: DepoAudio #2A2333, site #1A1521) |
| `foreground` | `--ds-ink` |
| `text2`, `muted-foreground`, `input` | `--ds-ink-2` |
| `border` | `--ds-line` |
| `ring` | `--ds-focus` |
| `primary`, `gold` | `--ds-gold` |
| `gold-hi` | `--ds-gold-hover` |
| `gold-press` | `--ds-gold-press` |
| `primary-foreground` | `--ds-on-gold` |
| `destructive` | `--ds-red` |
| `success`, `warning`, `blue`, speakers | app-only, no site name |

### Named rules
**The Gold Is Not Text Rule.** Gold never carries words. Text that sits on gold is plum-black.

**The AAA Rule.** Every text pair reaches 7:1 (4.5:1 only for large bold text on pressed gold). The brand-tokens test checks it.

## Typography

**Body:** Archivo (variable, bundled in `public/fonts`). **Mono:** Fragment Mono for timecodes, durations, file sizes, sample rates, hashes and diagnostics. No serif face.

Type roles come from depo-stack's `DESIGN.md` at workspace density (`base.type` in the tokens): h3 22px 700, lead 19px, body 14px, small 13px, label 12px 600, button 14px 700, code 13px.

### Named rules
**The Numbers Are Mono Rule.** Timecodes, durations, sizes and other figures someone might compare are mono with tabular figures. Prose about them is Archivo.

## Layout

**Shell:** a sidebar on the left (56px wide with icons only on narrow windows, 192px with labels from Tailwind's `sm` breakpoint up), holding the four tabs (Convert, Player, Library, Merge), the credit and Settings. The work area fills the rest. The top bar is 50px and the bottom bar 56px (`topbar-h`, `bottom-h`).

**Rhythm:** Tailwind's 4px scale. Rows are split by hairlines, not boxed.

**Narrow windows:** the sidebar drops to icons. Player and Settings controls keep 44px targets (WCAG 2.5.5).

## Elevation and depth

None. Depth is the board, card and popover steps plus ink lines. The only drawn edge is the 1px inset ring on a selected item.

**Shadows follow the site.** The owner chose on 2026-12-12 that the apps follow depostack.com's design file. DepoAudio takes PR 251's hard ink shadows when that PR merges, then the site's Stone look (Astryx's own look) when depostack.com moves to it, each on its own draft PR after the 1.2.0 release. Until then the app stays flat.

## Shapes

Square everywhere: every Tailwind radius resolves to the `radius` token, which is 0. `rounded-full` is kept only for the status dots and the Merge stepper numbers.

## Components

Controls are the local set in `src/components/ui` (button, badge, card, dialog, confirm dialog, input, label, segmented control, select, switch, tabs, tooltip) styled by the tokens. Shared pieces in `src/components/common` include the status chip, the waveform, the workspace header and the DepoStack mark.

**Astryx:** the DepoStack default UI system is Astryx. DepoAudio does not use it yet. Moving the controls to Astryx would be its own change, after the 1.2.0 release, and only with the owner's yes.

### Buttons
One gold primary per view. Secondary and ghost buttons are ink on the quiet fill. Unavailable is drawn in ink 2 with a hidden line, not as faded gold (see the comment in `src/components/ui/button.jsx`).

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
- Don't use gold for text, borders or tints.
- Don't round corners or add shadows.
- Don't add a serif face, a second accent color or decorative motion.
- Don't edit `src/styles/tokens.css` by hand.
