# Claude → AGY-BE: thêm việc cuối NT-6 — GÓI DỮ LIỆU ZIP đi kèm để máy khác giống 100%

Requested by the user: when the project is pushed to GitHub (only when the user says so), ship **one separate zip** so that teammates who pull it get exactly the same data as the user's machine. **Do not commit the zip to the repo.** Put it in a GitHub Release of the private repo, or on Drive, whichever the user chooses.

Build it after NT-6 has passed and after the final reseed (or from the current state, if the user wants to keep their own manual changes):
`pvh-data-bundle-<yyyyMMdd-HHmm>.zip` contains:
1. `db/thptphanvanhon_demo.dump`: `pg_dump -Fc` of the demo DB (all of V1–V5x + data). Write the SHA-256 and row counts of the standard tables to `db/fingerprint.json`.
2. `files/`: uploaded files and file storage the app actually uses (avatars, documents, attachments...). Check the real storage path in the config. **Do not include** `resource-cache` or the library book content (it is fetched from the third party).
3. `datasets/vnhsge/`: the VNHSGE dataset at `C:\pvh-native\datasets\vnhsge`. Check its licence and note the source in the README. If redistribution is not allowed, include only the download instructions and the checksum.
4. `restore-bundle.ps1`:
   - stop the stack
   - drop and recreate the DB
   - `pg_restore`
   - copy `files/` and `datasets/`
   - start the stack
   - check against `fingerprint.json`: all row counts and SHA values match, and the DL checks pass
5. `README.md` covering:
   - the matching commit
   - Flyway version
   - how to run it on a fresh machine after `setup-new-machine.ps1`
   - demo accounts, including the new M13 logins
   - **a statement that the bundle contains synthetic data only**
- **Never include**: `.env`, API keys (Gemini/OpenAI), SQLite DBs, `library-admin-access.txt`, the Mailpit DB, logs.
- Test it on a fresh separate DB (`thptphanvanhon_bundletest_demo`): restore, then the fingerprint matches 100% and the app opens with the right data. Record the result in `BAO-CAO-CUOI.md`.
- Also update `docs/nhom/CAI-DAT-CHO-NHOM.md` with a "Restore the full data bundle" section.
- Check that `.gitignore` covers `*.zip`, `*.dump`, `.env*` (except `.env.example`), `resource-cache/`.
