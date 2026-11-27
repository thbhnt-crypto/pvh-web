#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
B-VALIDATE.py - Tự động đối soát và kiểm chứng tính toàn vẹn của Ma trận 144 Tính năng (B-FEATURE-TRACE.csv)
Nhiệm vụ: AGY-B - T01
Dự án: Hệ sinh thái Website THPT Phan Văn Hớn tích hợp AI & Nested Learning
Baseline: PVH-20261111-HANDOFF-01
"""

import sys
import os
import csv
import re
from pathlib import Path

EXPECTED_MODULE_COUNTS = {
    "M01": 7,
    "M02": 14,
    "M03": 9,
    "M04": 8,
    "M05": 11,
    "M06": 16,
    "M07": 9,
    "M08": 13,
    "M09": 17,
    "M10": 12,
    "M11": 11,
    "M12": 10,
    "M13": 7,
}

EXPECTED_COLUMNS = [
    "feature_id",
    "test_id",
    "module",
    "actor_scope",
    "ui_route",
    "api",
    "service_schema",
    "implementation_state",
    "evidence_state",
    "owner_ticket",
    "gap",
    "acceptance_evidence_needed"
]

ALLOWED_IMPLEMENTATION_STATES = {"PRESENT", "PARTIAL", "ABSENT", "NEEDS_VERIFICATION"}
ALLOWED_EVIDENCE_STATES = {"STATIC_ONLY", "UNIT_MOCK", "HISTORICAL_LIVE", "PENDING"}

NATIVE_MAPPING_REQUIRED_FEATS = {
    "FEAT-M01-01",
    "FEAT-M01-03",
    "FEAT-M01-04",
    "FEAT-M01-05",
    "FEAT-M13-05",
    "FEAT-M13-07",
}

def main():
    print("=" * 80)
    print("AGY-B-T01: KIỂM CHỨNG MA TRẬN 144 TÍNH NĂNG VÀ BẰNG CHỨNG (B-VALIDATE)")
    print("=" * 80)

    base_dir = Path(__file__).resolve().parent
    csv_path = base_dir / "B-FEATURE-TRACE.csv"
    print(f"[*] Đường dẫn tệp đối soát: {csv_path}")

    if not csv_path.exists():
        print(f"[ERROR] Không tìm thấy tệp {csv_path}")
        return 1

    errors = []
    warnings = []

    # 1. Đọc và kiểm tra UTF-8
    try:
        with open(csv_path, "r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            columns = reader.fieldnames
            rows = list(reader)
    except Exception as e:
        print(f"[ERROR] Lỗi đọc tệp UTF-8: {e}")
        return 1

    print(f"[*] Đã đọc thành công {len(rows)} dòng dữ liệu từ CSV.")

    # 2. Kiểm tra cột
    if columns != EXPECTED_COLUMNS:
        errors.append(f"Danh sách cột không khớp.\nKỳ vọng: {EXPECTED_COLUMNS}\nThực tế: {columns}")
    else:
        print("[PASS] Định dạng và thứ tự 12 cột đầy đủ, chính xác.")

    # 3. Kiểm tra tổng số dòng
    if len(rows) != 144:
        errors.append(f"Tổng số dòng phải là đúng 144 (thực tế: {len(rows)})")
    else:
        print("[PASS] Đúng 144 dòng tính năng (144 FEAT).")

    # 4. Kiểm tra ID duy nhất và định dạng
    feat_ids = set()
    tc_ids = set()
    module_counter = {}

    for idx, row in enumerate(rows, start=1):
        fid = row.get("feature_id", "").strip()
        tcid = row.get("test_id", "").strip()
        mod = row.get("module", "").strip()
        imp_state = row.get("implementation_state", "").strip()
        ev_state = row.get("evidence_state", "").strip()
        ticket = row.get("owner_ticket", "").strip()
        gap = row.get("gap", "").strip()
        acc_crit = row.get("acceptance_evidence_needed", "").strip()

        # Check FEAT ID format
        if not re.match(r"^FEAT-M\d{2}-\d{2}$", fid):
            errors.append(f"Dòng {idx}: feature_id '{fid}' không đúng định dạng FEAT-Mxx-yy")
        if fid in feat_ids:
            errors.append(f"Dòng {idx}: Trùng lặp feature_id '{fid}'")
        feat_ids.add(fid)

        # Check TC ID format
        if not re.match(r"^TC-M\d{2}-\d{2}$", tcid):
            errors.append(f"Dòng {idx}: test_id '{tcid}' không đúng định dạng TC-Mxx-yy")
        if tcid in tc_ids:
            errors.append(f"Dòng {idx}: Trùng lặp test_id '{tcid}'")
        tc_ids.add(tcid)

        # Check Module count
        module_counter[mod] = module_counter.get(mod, 0) + 1

        # Check implementation_state
        if imp_state not in ALLOWED_IMPLEMENTATION_STATES:
            errors.append(f"Dòng {idx} ({fid}): implementation_state '{imp_state}' không hợp lệ (phải thuộc {ALLOWED_IMPLEMENTATION_STATES})")

        # Check evidence_state
        if ev_state not in ALLOWED_EVIDENCE_STATES:
            errors.append(f"Dòng {idx} ({fid}): evidence_state '{ev_state}' không hợp lệ (phải thuộc {ALLOWED_EVIDENCE_STATES})")
        if "ACCEPTED" in ev_state:
            errors.append(f"Dòng {idx} ({fid}): Không được phép gán trạng thái ACCEPTED trong lượt đối soát này")

        # Check owner_ticket
        if not ticket or not re.match(r"^T\d{2}(?:,\s*T\d{2})*$", ticket):
            errors.append(f"Dòng {idx} ({fid}): owner_ticket '{ticket}' không hợp lệ (phải có định dạng Txx)")

        # Check criteria
        if len(acc_crit) < 10:
            errors.append(f"Dòng {idx} ({fid}): Tiêu chí bằng chứng (acceptance_evidence_needed) quá ngắn hoặc để trống")

        # Check native mapping notes for specific features
        if fid in NATIVE_MAPPING_REQUIRED_FEATS:
            if not ("native" in gap.lower() or "native" in acc_crit.lower() or "thay thế" in gap.lower() or "gỡ bỏ" in gap.lower()):
                warnings.append(f"{fid}: Cần ghi rõ ánh xạ sang phương án native thay thế Docker/Redis")

    # 5. Đối chiếu số lượng theo Module
    print("-" * 80)
    print("ĐỐI SOÁT PHÂN BỔ TÍNH NĂNG THEO MODULE:")
    print(f"{'Module':<10}{'Kỳ vọng':<15}{'Thực tế':<15}{'Trạng thái':<10}")
    print("-" * 80)
    all_modules_match = True
    for mod, expected_count in EXPECTED_MODULE_COUNTS.items():
        actual_count = module_counter.get(mod, 0)
        status_str = "MATCH" if actual_count == expected_count else "MISMATCH"
        if actual_count != expected_count:
            all_modules_match = False
            errors.append(f"Module {mod} sai số lượng: kỳ vọng {expected_count}, thực tế {actual_count}")
        print(f"{mod:<10}{expected_count:<15}{actual_count:<15}{status_str:<10}")

    if all_modules_match:
        print("[PASS] Toàn bộ 13 modules đạt đúng tỷ lệ phân bổ: 7/14/9/8/11/16/9/13/17/12/11/10/7 (Tổng 144).")
    else:
        print("[FAIL] Phân bổ module không khớp với kế hoạch.")

    # 6. Thống kê trạng thái
    print("-" * 80)
    print("THỐNG KÊ TRẠNG THÁI HIỆN THỰC (IMPLEMENTATION STATE):")
    imp_counts = {}
    for r in rows:
        st = r["implementation_state"]
        imp_counts[st] = imp_counts.get(st, 0) + 1
    for st, count in sorted(imp_counts.items()):
        print(f"  - {st:<25}: {count:>3} ({count/144*100:.1f}%)")

    print("\nTHỐNG KÊ TRẠNG THÁI BẰNG CHỨNG (EVIDENCE STATE):")
    ev_counts = {}
    for r in rows:
        st = r["evidence_state"]
        ev_counts[st] = ev_counts.get(st, 0) + 1
    for st, count in sorted(ev_counts.items()):
        print(f"  - {st:<25}: {count:>3} ({count/144*100:.1f}%)")

    # 7. Tổng kết lỗi
    print("=" * 80)
    if warnings:
        print(f"[WARNINGS] Có {len(warnings)} cảnh báo:")
        for w in warnings:
            print(f"  [!] {w}")

    if errors:
        print(f"[FAILED] Phát hiện {len(errors)} lỗi trong ma trận:")
        for e in errors:
            print(f"  [X] {e}")
        return 1
    else:
        print("[SUCCESS] MA TRẬN 144 CHỨC NĂNG HỢP LỆ 100%. TẤT CẢ KIỂM CHỨNG ĐẠT.")
        print("Exit code: 0")
        return 0

if __name__ == "__main__":
    sys.exit(main())
