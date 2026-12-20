# Web progress fixes · PR #10 · 20 December 2026

## Done
- Applied tab ownership to lifecycle, scheduled saves and keyboard activation. A blocked page cannot rewrite progress while the active tab is banking a run.
- Caught exceptions reading the storage property. The game remains playable without persistent storage.
- Hosted gift and streak decisions use the HTTP Date header from the existing manifest plus elapsed performance time. Cold start and resume wait for verification before granting daily rewards. Reopening the gift or reconnecting retries. The rest of the game stays available. No new service or save schema.
- Added tools/test-web-progress.mjs. Updated multi-tab fixtures to require explicit takeover, and simulated a pre-lock writer for legacy merge coverage.

## Checks and limits
The Node suite passed, including both payout exit paths, denied storage, device-date jumps across reloads, bad responses, offline recovery and sleeping tabs. The rollback check also passed separately against main at 7270b91. The local Chromium launcher lacks its binary, so the Playwright portions were skipped. Check a real phone before release.

File and native builds still use their local clock. This guards against changing the device date on the web. Local saves can still be edited and an existing future-dated claim remains closed until its recorded day passes.

## Playbook
Test blocked tabs closing between the owner earning a payout and its queued write. Exercise throwing property getters along with throwing storage methods.
