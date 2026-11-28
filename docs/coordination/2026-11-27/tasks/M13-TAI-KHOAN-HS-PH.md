# M13 — Học sinh/phụ huynh accounts the way real schools do it (AGY-BE backend + AGY UI)

Requested by the user on 28/11 at 20:55. Work it **in parallel with NT-6** and include it in the final report. The merge rule stays the same: AGY approves AGY-BE's branch, AGY-BE approves AGY's branch, and AGY-BE merges.

## 1. Login
- **Học sinh:** the login name is the **mã học sinh** (for example `DS-HS-0350`). The first login uses an activation link or a temporary password, and the student must change the password afterwards.
- **Phụ huynh:** the login name is the **phone number** declared in the child's family record.
- **Staff:** keep the current usernames.
- The login form takes one field, "Mã học sinh / Số điện thoại / Tên đăng nhập". The error message is identical whether the account exists or not, so nobody can probe which accounts exist. Keep the current login rate limit.
- **Keep the old names `demo_school_*` working as aliases for now**, so the existing E2E tests and the QC scripts in `infra/scripts/acceptance/claude-qc/` don't break. `HUONG-DAN-RA-SOAT.md` must list the new login names.

## 2. Linking a parent to a child
1. **The school creates parent accounts in advance** from the father/mother entries in the family record (name, phone number, email). This happens when students are imported or when admissions are completed (M10). The activation link goes out by email (Mailpit) or simulated SMS.
2. **Automatic link, status `VERIFIED`:** every student whose family record lists that phone number is linked to the account straight away. One parent with several children picks the child at the top of the page.
3. **Phone number not in the record:** the parent signs up with phone + **child's mã học sinh + child's date of birth** + a simulated OTP. The link stays **pending until the homeroom teacher (GVCN) confirms it**. **Remove the "internal student ID" field** from `/guardians/link-requests` and the UI.
4. **Manual entry:** Giáo vụ can create or edit a student or parent by hand, add or remove a link, and resend the activation link. GVCN confirms or rejects link requests for their own class. Every link change is audited.

## 3. Bulk import (reuse the M7 infrastructure: preview with `previewToken` → confirm, Vietnamese error messages per row)
- **Excel template "Danh sách học sinh + thông tin gia đình" per class:**
  - mã HS (blank means generate one automatically), last/middle/first name, date of birth, gender, ethnicity, address
  - father: full name / phone / email
  - mother: full name / phone / email
  - other guardian (optional)
- Import results:
  - creates or updates students, family records, the student account and the parent accounts (siblings share one account through the phone number), and links them
  - validates the phone number format and date of birth, and flags duplicate codes or phones within the file
  - can be run again without creating duplicates
- **Export** the same template. Also export the account list for handing to the homeroom teacher: login name plus an activation code or link, **never a plain-text password**.
- Keep the existing CSV import, or have it go through the same validation.

## 4. What a parent sees (child's data only)
- Grades (only what has been published)
- Attendance and number of absences
- Timetable
- Exam timetable, room and candidate number
- Fees
- Notifications
- **Submitting a leave request for the child.** Reuse the existing `leave_requests` if there is one; the homeroom teacher approves it.
- The AI assistant for the "con tôi" questions it already supports.
- A parent can never see another student. Write tests for this.

## 5. Ready-made data ("dữ liệu thật sẵn")
The rules stay the same: **simulated data that looks real, no real people** (made-up names and phone numbers, using a range that cannot be dialled such as `0900 0xx xxx`, all clearly fake).
- All 504 current students:
  - mã HS used as the login name
  - family record with father and/or mother, phone and email
  - a parent account for **every student**, sharing an account for siblings: build about 20–30 sibling pairs
  - **most accounts activated, a few not yet activated** for the demo
  - a few pending link requests waiting for the homeroom teacher
- A sample import file `mau-nhap-hoc-sinh-gia-dinh.xlsx` with about 40 synthetic students: valid rows, rows with errors, and a sibling pair.
- Keep the seed reproducible (identical checksum over two runs) and add DL checks:
  - every student has an account whose login name equals their code
  - every student has at least one parent account linked `VERIFIED`
  - siblings share an account
  - 0 links pointing to a student outside the family record

## 6. Checks
- Backend:
  - integration tests for logging in by mã HS, by phone and with an old alias
  - auto link versus pending link
  - bulk import: correct file, file with errors, re-import
  - parent sees only their own child
  - GVCN confirms links only for their own class
  - `mvnw test -DliveIntegration=true` with 0 failures
- UI:
  - login form
  - parent: "Chọn con" switch, a "Con tôi" dashboard (grades, attendance, timetable, exams, fees), leave request form
  - Giáo vụ: student/parent management, link management, bulk import with preview
  - GVCN: link confirmation
  - E2E with teardown and screenshots at 1440 and 390
- Migration: next number after master (AGY-BE assigns it). Report in `reports/M13-REPORT.md`, and add M13 to `BAO-CAO-CUOI.md`.
