# 004: Kit sync to the playbook

**Status:** done (2026-11-29, not yet committed: Eugene commits on `agent-kit`; report `_reports/2026-11-29-004-kit-sync.md`)

**Goal:** bring Orbit Rush's agent kit up to `_playbook/` and add a rule that keeps every game's kit in step with the playbook. Eugene approved on 29 Nov 2026.
- `tools/hook_check.sh`: the template version, with the `stop_hook_active` escape.
- `CODING_STANDARDS.md`: no fallback defaults on `CONFIG`; saves never break; check plugin APIs against the pinned type definitions; no hard-coded screen size; touch, mouse and keyboard; test through public entry points; English-by-design names.
- `CLAUDE.md`: input rule, medium effort, playbook-sync rule, `Kit synced to playbook` date.
- `_playbook/`: playbook-sync rule, section on keeping it current, changelog; template updated.

**Done when:** the files above match; `bash tools/check.sh` still passes (no code changed).

**Out of scope:** any change to `www/`, `tools/check.mjs` or the review items 8–22.
