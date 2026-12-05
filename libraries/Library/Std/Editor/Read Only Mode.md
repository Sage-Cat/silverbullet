Adds commands and an action button (on mobile) for toggling read-only mode. Read-only mode is the reading view: every block stays rendered, wherever the cursor is. `Ctrl-e` (`Cmd-e` on Mac) switches between it and editing.

```space-lua
-- priority: 10
function toggleReadOnlyMode()
  local ro = editor.getUiOption("forcedROMode")
  ro = not ro
  editor.setUiOption("forcedROMode", ro)
  editor.rebuildEditorState()
  if ro then
    editor.flashNotification("Read-only mode enabled")
  else
    editor.flashNotification("Read-only mode disabled")
  end
end

if system.getMode() == "rw" then
  command.define {
    name = "Editor: Toggle Read Only Mode",
    key = "Ctrl-e",
    mac = "Cmd-e",
    requireEditor = "page",
    run = toggleReadOnlyMode
  }

  actionButton.define {
    icon = "lock",
    description = "Toggle read-only mode",
    mobile = true,
    run = toggleReadOnlyMode
  }
end
```
