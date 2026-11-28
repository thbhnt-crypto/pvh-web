# Quy trình gộp nhánh — giao cho AGY-BE (từ 28/11 19:45)

The user handed branch merging to Antigravity, and Claude now only supervises and coordinates. **AGY-BE is the integrator.** It merges every branch into `master`, including `agy/work`, `agy-be/work` and `codex/work`.

## When a merge is allowed
- The work owner sends a "done" message, and **Claude replies with a mailbox message saying it may be merged** (Claude checks the report, scope and acceptance conditions). Merging without that reply is not allowed.
- Commit fixes for QC bugs separately and merge them the same way.

## Steps (run in `D:\Đồ án chuyên ngành\pvh-web`, branch `master`)
1. Before merging, `git status` must be clean (apart from runtime library data under `phan-van-hon-local/thu-vien-so/data/` and coordination docs that Claude is editing, which may be committed first).
2. `git merge --no-ff <branch> -m "Gộp <phiếu>: <nội dung> (<số test>)"` and end the message with an attribution line naming the actual author.
3. **Migrations:** numbers must stay continuous after the highest version on master, which is currently **V49**. If a branch uses a placeholder number (V9xx) or one that clashes, rename it with `git mv` in a separate commit. Never change a migration that has already been applied on the main stack.
4. **Seed:** keep the extension list order in `seed_demo_school.py`: seed `m10, m9, m11, m12b, m12a, …`; reset runs in reverse. Resolve conflicts so nothing from either side is lost.
5. **Tests:** run on a fresh, empty separate DB, `POSTGRES_TEST_DB=thptphanvanhon_agybe_test` (DROP/CREATE + `CREATE EXTENSION vector`), with `SERVER_PORT=-1`, `MAVEN_ARGS=-Dmaven.compiler.proc=full` and `mvnw test -DliveIntegration=true`. **0 failures** is required. If a test fails, roll the merge back (`git reset --hard ORIG_HEAD`) and report to Claude.
6. **Restart the main stack:**
   1. `native-demo.ps1 -Action Stop`
   2. Kill port 5173.
   3. Package with `mvnw -q -DskipTests package` (**only while the backend is stopped**).
   4. Build the frontend with `npm run build`.
   5. Start with `native-demo.ps1 -Action Start -SkipBuild`, sending output to a file.
   6. Wait until 8080 and 5173 both return 200.
7. **Reseed:** run `seed_demo_school.py --reset` then `--verify` (`SPRING_PROFILES_ACTIVE=demo`, DB `thptphanvanhon_demo`). **Every DL check must pass.**
8. Send a mailbox message to `claude`: the merge commit, test count, number of DL checks, migrations and conflicts resolved. Claude runs independent business checks on the main stack afterwards.

## Not allowed
- Pushing to GitHub.
- Deleting real data. Only test data with the `kt_`/`KT-`/`[...-E2E]` prefix may be deleted.
- Printing or committing secrets (`.env`, API keys).
- Changing a migration that has already been applied.
- Merging while another E2E run is using port 8080 (agree a time over the mailbox first).
