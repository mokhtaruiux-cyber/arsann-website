# design-drift hook error: cause and fix

ARS-119 · 2026-12-10 · investigation only; no plugin file was changed.

## Symptom

After every Write or Edit, the `design-drift@inline` plugin reports a blocking PostToolUse hook error:

```
python3 /Users/mokhtar/Library/Application Support/Claude/local-agent-mode-sessions/<…>/rpm/plugin_01QnsyN25J3BjQy2wxFPXALs/hooks/scripts/drift-scanner.py
… can't open file '/Users/mokhtar/Library/Application': [Errno 2] No such file or directory
```

The write itself always succeeds. Only the check fails.

## Cause

The plugin's `hooks/hooks.json` runs:

```json
"command": "python3 ${CLAUDE_PLUGIN_ROOT}/hooks/scripts/drift-scanner.py"
```

1. `${CLAUDE_PLUGIN_ROOT}` expands to a folder under `~/Library/Application Support/…`.
2. That path contains a space, and the variable is not quoted.
3. The shell splits it at the space, so Python is asked to open `/Users/mokhtar/Library/Application` and stops.

This is a bug in the plugin's hook definition. It is not in the ARSANN repository or in the Claude settings.

## What the safeguard does in this project today

`drift-scanner.py` exits without checking anything in these cases:
- the file is not a UI file (`.css .scss .sass .tsx .jsx .html .vue .svelte`);
- no `.design-lock` file is found in the working folder or above it;
- the lock names no brand.

There is no `.design-lock` anywhere in `~/ARSANN`. So even with the path fixed, the scanner would check nothing in this project. The error is noise; no design check is being lost. If the owner adds a `.design-lock`, the check will start working only once the path is quoted.

## Correct fix (for the plugin's maintainer or the owner; not done here)

Quote the script path in `hooks/hooks.json`:

```json
"command": "python3 \"${CLAUDE_PLUGIN_ROOT}/hooks/scripts/drift-scanner.py\""
```

Then reinstall or update the plugin so that every installed copy gets the fix. There are about 69 session copies under `local-agent-mode-sessions/`; they are regenerated from the installed plugin.

Upstream: <https://github.com/ihlamury/design-drift>. An issue there would fix it for all users whose home folder path contains a space.

## What was not done, on purpose

- The plugin was not disabled and its hook was not removed. The approval said not to weaken the safeguard.
- No file under `~/Library/Application Support/Claude/` was edited. Those paths are owner-managed, and auto-mode rules block edits there.
- No `.design-lock` was created. Choosing a design-system brand for ARSANN is an owner decision.
