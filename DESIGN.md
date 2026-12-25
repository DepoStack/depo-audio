---
name: DepoAudio
description: The desktop app for converting, playing, merging and organizing court recordings.
tokens: design/tokens.json (generated to src/styles/tokens.css with npm run tokens)
---

# Design System: DepoAudio

DepoAudio is a small desktop tool that someone keeps open beside a transcript: a sidebar, four tabs, and a list or a player in the middle. This file is its whole design system. The app and depoaudio.com share the palette and typefaces, and each repository keeps its own copy.

The structure and spacing follow Apple's Human Interface Guidelines. The controls are shadcn/ui components on Tailwind. The colors and typefaces are DepoAudio's.

## Where things live

| What | Where |
|---|---|
| Colors, type sizes, corners, shadows, focus ring | `design/tokens.json`. Run `npm run tokens` after a change. |
| Generated CSS | `src/styles/tokens.css`. Never edit it by hand; CI fails if it differs. |
| Type and layout classes | `src/globals.css` |
| Controls | `src/components/ui`. Add new shadcn/ui parts there. No other component library. |
| Icons | `lucide-react`. The app's own mark is in `src/components/common/Icons.jsx`. |
| Product names as outlines | `src/components/common/Wordmark.jsx` |
| Checks on all of this | `src/__tests__/brand-tokens.test.js` |

## Direction and dials (Antislop)

People open DepoAudio to get a file converted or to listen to one, usually while working on something else. The three dials are set for that.

| Dial | Setting | Reason |
|---|---|---|
| ENERGY | 1 of 3 (calm) | The file list and the player are the work. Nothing around them should pull the eye. |
| RHYTHM | 1 of 3 (calm) | Lists, settings and the player read best on one spacing scale with ruled rows. |
| MOTION | 1 of 3 (calm) | Only work in progress and playback move. |

## Color

Role names are under `semantic.light` and `semantic.dark` in the tokens.

| Role | Day | Night | Use |
|---|---|---|---|
| `background` | #FFFFFF | #101018 | The page |
| `surface` | #F0F0F7 | #1B1B21 | Sidebar, side panes, bottom bars, the drop zone |
| `card`, `popover` | #FFFFFF | #1B1B21, #25252A | Cards; menus and dialogs |
| `secondary`, `muted`, `accent` | #E2E2E8 | #32323A | The quiet fill: hovers, tracks, the selected row |
| `border` | #E2E2E8 | #36363E | Hairlines |
| `input` | #848489 | #8B8B92 | The outline of every control |
| `foreground` | #20182A | #EEEAF2 | Text, icons and drawn lines |
| `text2` (`text-ink-2`) | #453B51 | #C9C1D3 | Secondary text |
| `primary` | #E8A33A | #E8A33A | The one main action in a view |
| `destructive` | #8E1C15 | #FF9E91 | Errors and delete |

`success`, `warning` and `blue` mark status, always beside a word. Four speaker colors mark channels in the Player and Merge.

- **Amber is a fill, never text.** It is too light to read on white. Text on amber is ink plum. One amber action per view.
- **Selected means an ink mark on the quiet fill**: a bar at the left of a row, or an outline on a pill or tile. Color alone never says it.
- **Text reaches 7:1 (WCAG AAA) and outlines reach 3:1.** The exceptions are named in the test with their measured ratios: error red on the quiet fill, the outline on the quiet fill by day, and the label on amber while the button is held (6.5:1). Error text and lone outlines stay off the quiet fill.
- **Increased contrast.** When the computer asks for it (`prefers-contrast: more`), secondary text and control outlines take the full ink and hairlines rise to 3:1. The `contrast` group in the tokens holds these.

## Type

| Class | Face | Size | Use |
|---|---|---|---|
| `type-title` | Source Serif 4, 400 | 28px | A screen's or dialog's title |
| `type-heading` | Source Serif 4, 400 | 19px | Cards, panes, sections |
| `type-reading` | Source Serif 4, 400 | 17px | Transcript lines and the notes on them |
| body (default) | Interface font | 15px | Everything else |
| `type-small` | Interface font | 14px | Details and hints |
| `type-label` | Interface font, 600 | 13px | Field labels |
| `type-button` | Interface font, 600 | 15px | Buttons |
| `type-time`, `type-code` | Fragment Mono | 13px | Times, durations, sizes, paths, hashes |

- The interface font is the computer's own: San Francisco on a Mac, Segoe UI on Windows. Inter is bundled for computers with neither.
- 13px is the smallest size.
- Times are always in the fixed-width font, so digits line up from row to row.
- Transcript lines keep the line breaks and wording of the file. A certified transcript page, if DepoAudio ever shows one, keeps its own fixed-width layout and line numbers.

## Layout

- **Sidebar:** 64px with icons on a narrow window, 208px with labels. It holds the four tabs, the credit, Settings and the theme.
- **Player bar:** the seek bar shares a line with the name and time. In a window 760px wide or less it takes its own line, so it stays long enough to aim at.
- **200% scaling:** the smallest window is then 360 by 300. The sidebar closes up and the Player's controls wrap, so no button is cut off.
- **Spacing:** steps of 8px, with 4px inside a control. Page edges are 16, 24 or 32px by window width. Sections sit 24px apart.
- **Rows are ruled, not boxed.** A card holds content with a shape of its own: a settings section, the case list, a dialog.
- **The smallest window is 720 by 600.** Every screen has to work there. The Player's side panes become drawers.

## Targets

Every control answers across at least 44 by 44px. A button that looks smaller carries the `hit` class, which widens the clickable area without changing its size. Leave room between neighbors so the areas don't overlap. `hit` sets `position: relative`, so it can't go on an absolutely positioned element.

Two exceptions:

- **The dividers between Player panes** are thin. The arrow keys resize them, and each pane has a hide button.
- **Links inside a sentence** are as tall as their line.

## Shape, depth and motion

- Corners: 4px inside a control, 8px for inputs, tiles and rows, 12px for cards and dialogs. Buttons, badges and segmented controls are pills.
- Three soft shadows: `shadow-low`, `shadow-med` for menus, `shadow-high` for dialogs. Cards are flat.
- Transitions run 150 to 250ms. `prefers-reduced-motion` stops them, and stops the loops.
- Focus is a 3px ring, 3px outside the control, or just inside it where the edge would clip it.
- In Windows' forced-colors modes, selected items and controls keep a real border.

## Components

- **Buttons:** 44px, or 36px with `hit` in a header or row. Amber for the main action, outlined for the rest, no outline for quiet actions. Unavailable is a dashed outline in secondary text, not a faded button.
- **Notices:** a 3px rule at the left: amber-brown for a warning, red for an error, ink for information.
- **Status chips:** an icon and a word.
- **Sliders:** a 10px outlined track in a 44px band, so an empty track still shows.
- **Dialogs:** serif title, close button at the top right, the main action at the bottom right.

## Brand

DepoAudio is its own brand. The app and its windows are named DepoAudio.

It carries one credit, "Powered by DepoStack", at the foot of the sidebar and in Settings > About, in a smaller size than the name. It links to depostack.com and connects nothing. The DepoStack mark is drawn only by `DepoStackMark.jsx`: never recolored, rotated or shadowed, and never under 24px. The logos don't change without the owner's approval.

## Decisions and reasons

| Decision | Reason |
|---|---|
| Working text is 15px; reading text is 17px | At 17px throughout, Convert and Settings no longer fit the smallest window without much more scrolling. The text people read at length is the transcript, and that is 17px. |
| Transcript rows are 44px | Each row is a button that moves the audio, so it needs the full target. About half as many lines fit on screen as before at the default window size, and fewer than half in the smallest window. |
| The Player's scrubber has its own line | Beside the buttons it was short. On a full-width line each pixel covers less time, which matters in a long recording. |
| Side panes and bars share one grey | The transcript is the only white area in the Player, so the eye goes there. |
| Cards are flat | A hairline on white already separates them. |
| Fonts are bundled unmodified | Source Serif's licence reserves its name for unaltered copies. They add about 270 KB to an app that also ships FFmpeg. |
| Product names are outlines | Each name keeps its shape without bundling a typeface for one word. |
| No San Francisco files or SF Symbols | Apple's licence doesn't let them ship in a Windows app. The Mac supplies its own font. |
- **Playback speed is a menu between − and +** (2026-12-25). Thirty-one speeds don't fit a row of buttons, and the row was hidden in windows under 1,024px.
- **Find marks matches with an underline, and the current one in reverse** (2026-12-25). Amber stays the color of the main action, and neither mark depends on color.

## Redesign later

These need more than a restyle and are left as they were:

- Library, Convert and Merge each open differently: Library has a small line above its title and Merge has no title.
- Some labels are in title case ("Add Files", "Check Sync") and others are not.
- The app opens Settings at "Model files", which most people never need.
- Settings > Playback keys explains every refused key in one long paragraph.
- The DepoAudio name could be redrawn in the new typeface. That is a logo change, so it needs the owner's approval.

## Rules

Do:

- Put a word beside every status color.
- Check a change in both themes, at 720 by 600, with increased contrast, and with the keyboard.

Don't:

- Don't use amber for text.
- Don't write a color, corner or shadow by hand.
- Don't put error text on the quiet fill.
- Don't add a second icon set or component library.
