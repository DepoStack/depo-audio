# Antislop skills in this repo

Copied unchanged from the `antislop-ai` npm package, version 4.1.0 ([miqdadbadjuber/anti-slop](https://github.com/miqdadbadjuber/anti-slop), [antislop.ai.id](https://antislop.ai.id)), MIT licensed (`LICENSE-antislop.txt` in this folder). `antislop-human` also carries its own `LICENSE-web-quality-skills`.

## What's here

| Skill | Use it for |
| --- | --- |
| `antislop` | The core filter. Every other antislop skill loads with it |
| `antislop-copywriting` | UI text, help pages, release notes and README copy |
| `antislop-code` | Code comments: drop generic ones, keep the useful ones, never touch the code |
| `antislop-layoutmobile` | Layouts that reflow from narrow windows to wide ones: grids, overflow, tap targets |
| `antislop-human` | Contrast, keyboard, focus, states; includes `contrast-check.py` |

Not copied: `antislop-ui` and `antislop-pixel`. They were not part of the agreed set; `DESIGN.md` is the direction for the UI.

## Where they sit in the workflow

- Design: check `DESIGN.md` with `antislop` before UI work starts.
- Implement: apply `antislop-copywriting`, `antislop-code`, `antislop-layoutmobile` and `antislop-human` to the change.
- Review: contrast and narrow-window checks with `antislop-human` and `antislop-layoutmobile` beside `/code-review`.

## Updating

Re-copy the five folders from a newer `antislop-ai` release and update the version above. The installer (`npx antislop-ai`) does the same copy and rewrites the block between the `antislop:start` and `antislop:end` markers in `CLAUDE.md`.
