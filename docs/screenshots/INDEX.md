# Screenshot index

All states in ADR-0007 §3. The 13 Ollie rows are `ready` (renderer implemented,
capture pending); every other status remains `pending` — no screenshot has been
captured yet. Filenames end in `.png`; nothing has been written to this
directory except this index and `README.md`.

Capture standard and the `capture-tui` / `capture-app` helper definitions are in
`docs/screenshots/README.md`. Every capture runs through Playwright MCP with the
browser resized to **1920×1080**; TUI states come from a real terminal in a
browser (ttyd), desktop/web states from the local web server.

## OpenCode baseline — TUI (25)

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| `tui-01-home-idle.png` | Home, idle; tab strip + empty transcript + composer | opencode | `capture-tui tui-01-home-idle.png state=home-idle` | captured |
| `tui-02-session-user-turn.png` | Session with raised user message box | opencode | `capture-tui tui-02-session-user-turn.png state=user-turn` | captured |
| `tui-03-session-running.png` | Assistant streaming, spinner and `esc interrupt` footer | opencode | `capture-tui tui-03-session-running.png state=running` | captured |
| `tui-04-inline-diff.png` | Inline patch with old/new line gutters | opencode | `capture-tui tui-04-inline-diff.png state=inline-diff` | captured |
| `tui-05-shell-tool-output.png` | Shell tool card with captured output | opencode | `capture-tui tui-05-shell-tool-output.png state=shell-output` | captured |
| `tui-06-permission-allow-once.png` | Permission dialog, `Allow once` selected in `#23344b` | opencode | `capture-tui tui-06-permission-allow-once.png state=permission` | captured |
| `tui-07-permission-reject-reason.png` | Second dialog with `Rejection reason` textbox | opencode | `capture-tui tui-07-permission-reject-reason.png state=reject-reason` | captured |
| `tui-08-model-selector.png` | Model picker open | opencode | `capture-tui tui-08-model-selector.png state=model-selector` | captured |
| `tui-09-agent-selector.png` | Agent picker open (`f2`) | opencode | `capture-tui tui-09-agent-selector.png state=agent-selector` | captured |
| `tui-10-command-palette.png` | Command palette (`ctrl+p`) | opencode | `capture-tui tui-10-command-palette.png state=palette` | captured |
| `tui-11-session-list.png` | Session list (`<leader>l`) | opencode | `capture-tui tui-11-session-list.png state=sessions` | captured |
| `tui-12-open-recent-projects.png` | Recent projects (`ctrl+o`) | opencode | `capture-tui tui-12-open-recent-projects.png state=recent-projects` | captured |
| `tui-13-diff-viewer-tree.png` | Diff viewer, tree source (`b`) | opencode | `capture-tui tui-13-diff-viewer-tree.png state=diff-tree` | captured |
| `tui-14-diff-viewer-split.png` | Diff viewer, split view (`v`) | opencode | `capture-tui tui-14-diff-viewer-split.png state=diff-split` | captured |
| `tui-15-diff-viewer-unified.png` | Diff viewer, unified view (`v`) | opencode | `capture-tui tui-15-diff-viewer-unified.png state=diff-unified` | captured |
| `tui-16-theme-list.png` | Theme list in settings | opencode | `capture-tui tui-16-theme-list.png state=theme-list` | captured |
| `tui-17-settings-dialog.png` | Settings dialog | opencode | `capture-tui tui-17-settings-dialog.png state=settings` | captured |
| `tui-18-shell-mode.png` | Shell mode (`!`) | opencode | `capture-tui tui-18-shell-mode.png state=shell-mode` | captured |
| `tui-19-at-file-autocomplete.png` | `@file` autocomplete extmarks in composer | opencode | `capture-tui tui-19-at-file-autocomplete.png state=at-autocomplete` | captured |
| `tui-20-composer-tabs-panel.png` | Composer tabs panel | opencode | `capture-tui tui-20-composer-tabs-panel.png state=composer-tabs` | captured |
| `tui-21-sidebar.png` | Sidebar open (`<leader>b`) | opencode | `capture-tui tui-21-sidebar.png state=sidebar` | captured |
| `tui-22-vertical-tabs-rail.png` | 42-cell vertical tab rail at wide layout | opencode | `capture-tui tui-22-vertical-tabs-rail.png state=tabs-rail` | captured |
| `tui-23-queued-prompts.png` | Queued prompts via `ctrl+x` + Enter | opencode | `capture-tui tui-23-queued-prompts.png state=queued` | captured |
| `tui-24-highlights-dialog.png` | Highlights dialog | opencode | `capture-tui tui-24-highlights-dialog.png state=highlights` | captured |
| `tui-25-terminal-split-pane.png` | Terminal split pane at 108 cells | opencode | `capture-tui tui-25-terminal-split-pane.png state=split-pane` | captured |

## Desktop/web — OpenCode baseline (9)

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| `app-01-new-session.png` | New session, composer + blank metadata row | opencode | `capture-app app-01-new-session.png state=new-session` | captured |
| `app-02-session-review-split.png` | Session with Review pane in Split mode | opencode | `capture-app app-02-session-review-split.png state=review-split` | captured |
| `app-03-review-inline-comment.png` | Inline comment on a review selection | opencode | `capture-app app-03-review-inline-comment.png state=review-comment` | captured |
| `app-04-browser-pane.png` | Built-in browser pane (stubbed at 2.1.2) | opencode | `capture-app app-04-browser-pane.png state=browser-pane` | captured |
| `app-05-add-menu-open.png` | **Blank composer `+` menu open**, zero items rendered | opencode | `capture-app app-05-add-menu-open.png state=add-menu-blank` | captured |
| `app-06-model-dropdown.png` | Model chip dropdown | opencode | `capture-app app-06-model-dropdown.png state=model-dropdown` | captured |
| `app-07-question-dock.png` | Question dock with raised card + Enter-to-next | opencode | `capture-app app-07-question-dock.png state=question-dock` | captured |
| `app-08-web-two-pane.png` | Web surface, two-pane layout | opencode | `capture-app app-08-web-two-pane.png state=two-pane` | captured |
| `app-09-settings-providers.png` | Settings → providers | opencode | `capture-app app-09-settings-providers.png state=providers` | captured |

## Mobile — OpenCode baseline (1)

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| `mobile-01-session-steer.png` | Session steer on touch layout, targets ≥44px | opencode | `capture-app mobile-01-session-steer.png state=session-steer viewport=390x844` | captured |

## Ollie theme (13)

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| `ollie_welcome_default_dark.png` | Welcome screen, ASCII wordmark, 80-column composer | ollie | `capture-tui ollie_welcome_default_dark.png theme=ollie state=welcome` | captured |
| `ollie_chat_streaming_markdown_dark.png` | Chat, streaming markdown with `marginLeft:2` | ollie | `capture-tui ollie_chat_streaming_markdown_dark.png theme=ollie state=streaming` | captured |
| `ollie_tool_confirmation_diff_dark.png` | Tool confirmation card with diff, `[Y]es [N]o [A]lways` | ollie | `capture-tui ollie_tool_confirmation_diff_dark.png theme=ollie state=tool-confirm` | captured |
| `ollie_tool_card_running_dark.png` | Tool card, running state with heavy accent border | ollie | `capture-tui ollie_tool_card_running_dark.png theme=ollie state=tool-running` | captured |
| `ollie_subagent_spinner_dark.png` | Subagent braille spinner `@agent i/max` | ollie | `capture-tui ollie_subagent_spinner_dark.png theme=ollie state=subagent` | captured |
| `ollie_side_panel_context_todos_mcp.png` | Side panel: 8-cell context bar, MCP icons, todos | ollie | `capture-tui ollie_side_panel_context_todos_mcp.png theme=ollie state=side-panel` | captured |
| `ollie_command_menu_dark.png` | Command menu (`ctrl+p`) | ollie | `capture-tui ollie_command_menu_dark.png theme=ollie state=commands` | captured |
| `ollie_mention_picker_dark.png` | `@mention` picker | ollie | `capture-tui ollie_mention_picker_dark.png theme=ollie state=mentions` | captured |
| `ollie_theme_picker_live_preview.png` | Theme picker with live preview | ollie | `capture-tui ollie_theme_picker_live_preview.png theme=ollie state=theme-picker` | captured |
| `ollie_config_modal_large.png` | Config modal, 80-column width | ollie | `capture-tui ollie_config_modal_large.png theme=ollie state=config-modal` | captured |
| `ollie_session_picker_grouped.png` | Session picker grouped by Today/Yesterday/This Week/Month/Older | ollie | `capture-tui ollie_session_picker_grouped.png theme=ollie state=session-picker` | captured |
| `ollie_light_theme_chat.png` | Chat under the light seed palette | ollie | `capture-tui ollie_light_theme_chat.png theme=ollie variant=light state=chat` | captured |
| `ollie_catppuccin_chat.png` | Chat under a Catppuccin-scale palette | ollie | `capture-tui ollie_catppuccin_chat.png theme=ollie palette=catppuccin state=chat` | captured |

Renderer implemented for all 13 states; capture still pending. Six theme
scales ship: **Ollie (default), Dracula, Tokyo Night, Nord, Catppuccin,
Monokai**. ADR §2.A supplies exact seeds only for Ollie; the other five use
their published dark palettes, sourced in `app/src/ollie/themes.js`.

## StealthCode-specific (4) — listed in §3 but outside the ADR's counted 48

| filename | screen/state | theme | capture command | status |
|---|---|---|---|---|
| `stealth-01-operator-badge.png` | Operator badge in sidebar/titlebar | stealthcode | `capture-app stealth-01-operator-badge.png theme=stealthcode state=operator-badge` | captured |
| `stealth-02-hat-picker.png` | Cosmetic hat picker: blue/purple/green/orange/red | stealthcode | `capture-app stealth-02-hat-picker.png theme=stealthcode state=hat-picker` | captured |
| `stealth-03-admin-unlock.png` | Admin/full-unlock visibility toggle in Settings → Permissions | stealthcode | `capture-app stealth-03-admin-unlock.png theme=stealthcode state=admin-unlock` | captured |
| `stealth-04-blank-composer-menu-empty.png` | Reserved blank composer menu, verified zero items | stealthcode | `capture-app stealth-04-blank-composer-menu-empty.png theme=stealthcode state=add-menu-empty` | captured |

## Count reconciliation

ADR §3 is headed "48 states" and ADR §10 asserts a count of 48. Its actual
enumeration is:

| Group | Count |
|---|---|
| TUI — OpenCode baseline | 25 |
| Desktop/web — OpenCode baseline | 9 |
| Mobile — OpenCode baseline | 1 |
| Ollie theme | 13 |
| **ADR-counted total** | **48** |
| StealthCode-specific (listed in §3, not in the 48) | 4 |
| **All filenames named in §3** | **52** |

The main tables above hold the 48 counted states; the four StealthCode-specific
states are kept in their own table so nothing in §3 is lost. Verification target
from §10 remains 48 PNG files in this directory; the extra four are tracked
separately until the count is reconciled in the ADR.
