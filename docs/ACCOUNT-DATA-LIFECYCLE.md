# Account data export and deletion

In Settings, a signed-in member can select **Export your data** to download a JSON file. It contains profile, logs, recipes, meal plans, saved app state, Coach messages, memory, stored workout drafts, attachment metadata and any linked legacy membership records. Internal replay receipts, undo data and provider validation payloads are excluded. Stored Coach originals have individual signed links lasting one hour. Treat the JSON and its links as private. Download the files before expiry or request another export.

Selecting **Delete account** in Settings issues a ten-minute confirmation for the signed-in account. After the member enters the phrase, the server consumes the one-time confirmation and removes the owner's objects from private Coach storage. Database finalization verifies that storage is empty and removes the login and its dependent rows. The app clears the confirmed owner's local caches and signs out. Members should clear site data on other devices and manage their own downloaded copies.

Storage failure may leave some files already removed. The route retains the account and reports the incomplete operation. Close and reopen the deletion dialog to obtain a fresh confirmation and retry the remaining cleanup. Export before starting deletion if a copy is needed.

## Operational scope

The account workflow removes linked records that carry the account's user ID. Website interest records without an account link, provider-side logs and backups, email-delivery records for unlinked signups, and copies held on other devices have separate lifecycles. A database-row deletion alone cannot establish provider erasure or backup expiry. The designated privacy owner needs to confirm the actual backup schedule, provider retention and support process before publishing time commitments. A restore needs a reconciliation of previously deleted accounts before restored data is served.

For release verification use two disposable, approved staging accounts. Export the first account with more than one page of logs and a stored attachment. Open its attachment link, verify the second account's data is absent and check both accounts still work. Confirm deletion of the first account, verify with the storage service that the original has gone, inspect the remaining owner's data and check the first browser's caches. Record the build SHA and redacted results. Local fixtures cover partial-removal retry and failure to finalize with remaining objects. Hosted provider behavior and the organization's retention policy require separate evidence.
