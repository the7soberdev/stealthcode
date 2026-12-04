# Screenshot index

52 PNG files are present in this directory, all captured at **1920×1080**. This
file is the authority for the filename → state mapping; the capture standard,
helper definitions, and terminal-in-browser setup are in
[`README.md`](README.md). Theme coverage by palette is summarized in
[`docs/THEMES.md`](../THEMES.md).

Every table below references a file that exists in this directory. Verification:

```sh
ls docs/screenshots/*.png | wc -l        # 52
python3 - <<'EOF'
import struct, glob
for f in sorted(glob.glob("docs/screenshots/*.png")):
    w, h = struct.unpack(">II", open(f, "rb").read(24)[16:24])
    assert (w, h) == (1920, 1080), f
print("all 1920x1080")
EOF
```

## TUI — OpenCode baseline (25)

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| [`tui-01-home-idle.png`](tui-01-home-idle.png) | Home, idle; tab strip + empty transcript + composer | opencode | `capture-tui tui-01-home-idle.png state=home-idle` | captured |
| [`tui-02-session-user-turn.png`](tui-02-session-user-turn.png) | Session with raised user message box | opencode | `capture-tui tui-02-session-user-turn.png state=user-turn` | captured |
| [`tui-03-session-running.png`](tui-03-session-running.png) | Assistant streaming, spinner and `esc interrupt` footer | opencode | `capture-tui tui-03-session-running.png state=running` | captured |
| [`tui-04-inline-diff.png`](tui-04-inline-diff.png) | Inline patch with old/new line gutters | opencode | `capture-tui tui-04-inline-diff.png state=inline-diff` | captured |
| [`tui-05-shell-tool-output.png`](tui-05-shell-tool-output.png) | Shell tool card with captured output | opencode | `capture-tui tui-05-shell-tool-output.png state=shell-output` | captured |
| [`tui-06-permission-allow-once.png`](tui-06-permission-allow-once.png) | Permission dialog, `Allow once` selected in `#23344b` | opencode | `capture-tui tui-06-permission-allow-once.png state=permission` | captured |
| [`tui-07-permission-reject-reason.png`](tui-07-permission-reject-reason.png) | Second dialog with `Rejection reason` textbox | opencode | `capture-tui tui-07-permission-reject-reason.png state=reject-reason` | captured |
| [`tui-08-model-selector.png`](tui-08-model-selector.png) | Model picker open | opencode | `capture-tui tui-08-model-selector.png state=model-selector` | captured |
| [`tui-09-agent-selector.png`](tui-09-agent-selector.png) | Agent picker open (`f2`) | opencode | `capture-tui tui-09-agent-selector.png state=agent-selector` | captured |
| [`tui-10-command-palette.png`](tui-10-command-palette.png) | Command palette (`ctrl+p`) | opencode | `capture-tui tui-10-command-palette.png state=palette` | captured |
| [`tui-11-session-list.png`](tui-11-session-list.png) | Session list (`<leader>l`) | opencode | `capture-tui tui-11-session-list.png state=sessions` | captured |
| [`tui-12-open-recent-projects.png`](tui-12-open-recent-projects.png) | Recent projects (`ctrl+o`) | opencode | `capture-tui tui-12-open-recent-projects.png state=recent-projects` | captured |
| [`tui-13-diff-viewer-tree.png`](tui-13-diff-viewer-tree.png) | Diff viewer, tree source (`b`) | opencode | `capture-tui tui-13-diff-viewer-tree.png state=diff-tree` | captured |
| [`tui-14-diff-viewer-split.png`](tui-14-diff-viewer-split.png) | Diff viewer, split view (`v`) | opencode | `capture-tui tui-14-diff-viewer-split.png state=diff-split` | captured |
| [`tui-15-diff-viewer-unified.png`](tui-15-diff-viewer-unified.png) | Diff viewer, unified view (`v`) | opencode | `capture-tui tui-15-diff-viewer-unified.png state=diff-unified` | captured |
| [`tui-16-theme-list.png`](tui-16-theme-list.png) | Theme list in settings | opencode | `capture-tui tui-16-theme-list.png state=theme-list` | captured |
| [`tui-17-settings-dialog.png`](tui-17-settings-dialog.png) | Settings dialog | opencode | `capture-tui tui-17-settings-dialog.png state=settings` | captured |
| [`tui-18-shell-mode.png`](tui-18-shell-mode.png) | Shell mode (`!`) | opencode | `capture-tui tui-18-shell-mode.png state=shell-mode` | captured |
| [`tui-19-at-file-autocomplete.png`](tui-19-at-file-autocomplete.png) | `@file` autocomplete extmarks in composer | opencode | `capture-tui tui-19-at-file-autocomplete.png state=at-autocomplete` | captured |
| [`tui-20-composer-tabs-panel.png`](tui-20-composer-tabs-panel.png) | Composer tabs panel | opencode | `capture-tui tui-20-composer-tabs-panel.png state=composer-tabs` | captured |
| [`tui-21-sidebar.png`](tui-21-sidebar.png) | Sidebar open (`<leader>b`) | opencode | `capture-tui tui-21-sidebar.png state=sidebar` | captured |
| [`tui-22-vertical-tabs-rail.png`](tui-22-vertical-tabs-rail.png) | 42-cell vertical tab rail at wide layout | opencode | `capture-tui tui-22-vertical-tabs-rail.png state=tabs-rail` | captured |
| [`tui-23-queued-prompts.png`](tui-23-queued-prompts.png) | Queued prompts via `ctrl+x` + Enter | opencode | `capture-tui tui-23-queued-prompts.png state=queued` | captured |
| [`tui-24-highlights-dialog.png`](tui-24-highlights-dialog.png) | Highlights dialog | opencode | `capture-tui tui-24-highlights-dialog.png state=highlights` | captured |
| [`tui-25-terminal-split-pane.png`](tui-25-terminal-split-pane.png) | Terminal split pane at 108 cells | opencode | `capture-tui tui-25-terminal-split-pane.png state=split-pane` | captured |

## App — desktop/web baseline (9)

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| [`app-01-new-session.png`](app-01-new-session.png) | New session, composer + blank metadata row | opencode | `capture-app app-01-new-session.png state=new-session` | captured |
| [`app-02-session-review-split.png`](app-02-session-review-split.png) | Session with Review pane in Split mode | opencode | `capture-app app-02-session-review-split.png state=review-split` | captured |
| [`app-03-review-inline-comment.png`](app-03-review-inline-comment.png) | Inline comment on a review selection | opencode | `capture-app app-03-review-inline-comment.png state=review-comment` | captured |
| [`app-04-browser-pane.png`](app-04-browser-pane.png) | Built-in browser pane (stubbed at 2.1.2) | opencode | `capture-app app-04-browser-pane.png state=browser-pane` | captured |
| [`app-05-add-menu-open.png`](app-05-add-menu-open.png) | Blank composer `+` menu open, zero items rendered | opencode | `capture-app app-05-add-menu-open.png state=add-menu-blank` | captured |
| [`app-06-model-dropdown.png`](app-06-model-dropdown.png) | Model chip dropdown | opencode | `capture-app app-06-model-dropdown.png state=model-dropdown` | captured |
| [`app-07-question-dock.png`](app-07-question-dock.png) | Question dock with raised card + Enter-to-next | opencode | `capture-app app-07-question-dock.png state=question-dock` | captured |
| [`app-08-web-two-pane.png`](app-08-web-two-pane.png) | Web surface, two-pane layout | opencode | `capture-app app-08-web-two-pane.png state=two-pane` | captured |
| [`app-09-settings-providers.png`](app-09-settings-providers.png) | Settings → providers | opencode | `capture-app app-09-settings-providers.png state=providers` | captured |

## Mobile — touch layout (1)

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| [`mobile-01-session-steer.png`](mobile-01-session-steer.png) | Session steer on touch layout, targets ≥44px | opencode | `capture-app mobile-01-session-steer.png state=session-steer viewport=390x844` | captured |

The mobile frame is staged in the 1920×1080 canvas with a 390×844 emulated
device pane (`README.md`).

## Theme screenshots (14)

These frames carry the theme evidence. All 13 `ollie_*` files are listed here
plus the picker frame `tui-16-theme-list.png`, which also appears in the TUI
table. Palette definitions and the full gallery are in
[`docs/THEMES.md`](../THEMES.md).

| filename | theme id | what it shows |
|---|---|---|
| [`tui-16-theme-list.png`](tui-16-theme-list.png) | opencode | Theme list inside settings, the picker surface. |
| [`ollie_welcome_default_dark.png`](ollie_welcome_default_dark.png) | ollie | Welcome screen, ASCII wordmark, 80-column composer. |
| [`ollie_chat_streaming_markdown_dark.png`](ollie_chat_streaming_markdown_dark.png) | ollie | Chat, streaming markdown with `marginLeft:2`. |
| [`ollie_tool_confirmation_diff_dark.png`](ollie_tool_confirmation_diff_dark.png) | ollie | Tool confirmation card with diff, `[Y]es [N]o [A]lways`. |
| [`ollie_tool_card_running_dark.png`](ollie_tool_card_running_dark.png) | ollie | Tool card, running state with heavy accent border. |
| [`ollie_subagent_spinner_dark.png`](ollie_subagent_spinner_dark.png) | ollie | Subagent braille spinner `@agent i/max`. |
| [`ollie_side_panel_context_todos_mcp.png`](ollie_side_panel_context_todos_mcp.png) | ollie | Side panel: 8-cell context bar, MCP icons, todos. |
| [`ollie_command_menu_dark.png`](ollie_command_menu_dark.png) | ollie | Command menu (`ctrl+p`). |
| [`ollie_mention_picker_dark.png`](ollie_mention_picker_dark.png) | ollie | `@mention` picker. |
| [`ollie_theme_picker_live_preview.png`](ollie_theme_picker_live_preview.png) | ollie | Theme picker with live preview. |
| [`ollie_config_modal_large.png`](ollie_config_modal_large.png) | ollie | Config modal, 80-column width. |
| [`ollie_session_picker_grouped.png`](ollie_session_picker_grouped.png) | ollie | Session picker grouped Today/Yesterday/This Week/Month/Older. |
| [`ollie_light_theme_chat.png`](ollie_light_theme_chat.png) | light | Chat under the light seed palette. |
| [`ollie_catppuccin_chat.png`](ollie_catppuccin_chat.png) | catppuccin | Chat under the Catppuccin-scale palette. |

No screenshot exists for the `dracula`, `tokyo-night`, or `nord` TUI ids;
`docs/THEMES.md` records those rows as `none`.

## Identity screenshots (4)

StealthCode-specific surfaces: operator ownership, cosmetic hat identity, the
admin/full-unlock visibility control, and the reserved blank composer menu.
Identity rules are in [`docs/IDENTITY.md`](../IDENTITY.md).

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| [`stealth-01-operator-badge.png`](stealth-01-operator-badge.png) | Operator badge in sidebar/titlebar | stealthcode | `capture-app stealth-01-operator-badge.png theme=stealthcode state=operator-badge` | captured |
| [`stealth-02-hat-picker.png`](stealth-02-hat-picker.png) | Cosmetic hat picker: blue/purple/green/orange/red | stealthcode | `capture-app stealth-02-hat-picker.png theme=stealthcode state=hat-picker` | captured |
| [`stealth-03-admin-unlock.png`](stealth-03-admin-unlock.png) | Admin/full-unlock visibility toggle in Settings → Permissions | stealthcode | `capture-app stealth-03-admin-unlock.png theme=stealthcode state=admin-unlock` | captured |
| [`stealth-04-blank-composer-menu-empty.png`](stealth-04-blank-composer-menu-empty.png) | Reserved blank composer menu, verified zero items | stealthcode | `capture-app stealth-04-blank-composer-menu-empty.png theme=stealthcode state=add-menu-empty` | captured |

The boot banner (`design/BOOT_BANNER.txt`) has no screenshot; it is a text
asset with usage rules in `docs/IDENTITY.md`.

## Capture instructions

All captures run through Playwright MCP. Full setup is in
[`README.md`](README.md); the short form:

**TUI frames** — real terminal in a browser, 100-column cell grid, truecolor:

```sh
ttyd -p 7681 env TERM=xterm-256color COLORTERM=truecolor \
  bash -c 'stty cols 100; exec bash'
```

```
browser_resize({ width: 1920, height: 1080 })
browser_navigate({ url: "http://127.0.0.1:7681/" })
browser_press_key({ key: "<state-specific key>" })
browser_take_screenshot({ filename: "docs/screenshots/<filename>.png",
                           type: "png", fullPage: false, scale: "css" })
```

**Desktop/web frames** — local server on `49374` (`28894` on Windows) or the
Tauri surface:

```
browser_resize({ width: 1920, height: 1080 })
browser_emulate_media({ colorScheme: "dark", media: "screen" })
browser_navigate({ url: "http://127.0.0.1:49374/<state>" })
browser_take_screenshot({ filename: "docs/screenshots/<filename>.png",
                           type: "png", fullPage: false, scale: "css" })
```

Capture checklist:

1. `browser_resize` returned 1920×1080.
2. `stty size` inside ttyd reports 100 columns; `TERM=xterm-256color` and
   `COLORTERM=truecolor` are present.
3. The theme id and variant came from `design/themes/` or the TUI registry, not
   from a 2.4-only theme id.
4. Features absent at 2.1.2 (browser v2, speed chip, MCP push) show the disabled
   control with its "requires newer base" label.
5. The blank composer menu (`app-05`, `stealth-04`) renders zero items.
6. The final PNG is inspected at 1920×1080 before it is referenced here.

After capture: generate 480px thumbnails into `docs/screenshots/thumbs/` and
`docs/screenshots/contact-sheet.png`, then update this index.

## Count reconciliation

| Group | Count |
|---|---|
| TUI — OpenCode baseline | 25 |
| App — desktop/web baseline | 9 |
| Mobile | 1 |
| Theme — Ollie frames | 13 |
| Identity — StealthCode-specific | 4 |
| **Total PNG files** | **52** |

52 filenames are named in ADR-0007 §3; 52 PNGs are present. `INDEX.md` holds
the 48 ADR-counted states plus the four StealthCode-specific states in their own
tables, so nothing named in the ADR is missing.
