#!/usr/bin/env python3
"""
B-VALIDATE.py (Revision R2) - 11/11/2026
Bộ kiểm tra tính hợp lệ và toàn vẹn của Ma trận Chức năng (B-FEATURE-TRACE.csv)
và Bảng độ bao phủ Kiểm thử (B-TC-COVERAGE.csv) đối soát với Catalog gốc của Codex.
"""

import sys
import os
import csv
import json
import argparse
from collections import defaultdict

def parse_args():
    parser = argparse.ArgumentParser(description="Kiểm tra đối soát ma trận B-FEATURE-TRACE và B-TC-COVERAGE (R2)")
    script_dir = os.path.dirname(os.path.abspath(__file__))
    parser.add_argument("--trace", default=os.path.join(script_dir, "B-FEATURE-TRACE.csv"), help="Đường dẫn B-FEATURE-TRACE.csv")
    parser.add_argument("--coverage", default=os.path.join(script_dir, "B-TC-COVERAGE.csv"), help="Đường dẫn B-TC-COVERAGE.csv")
    parser.add_argument("--feat-catalog", default=os.path.join(script_dir, "C-FEATURE-CATALOG.csv"), help="Đường dẫn C-FEATURE-CATALOG.csv")
    parser.add_argument("--tc-catalog", default=os.path.join(script_dir, "C-TEST-CATALOG.csv"), help="Đường dẫn C-TEST-CATALOG.csv")
    parser.add_argument("--snapshot-root", default=r"D:\pvh-handoff-20261111\accepted-T02-R1", help="Snapshot source root đóng băng T02 R1")
    parser.add_argument("--evidence-root", default=r"D:\đồ án chuyên ngành", help="Project evidence root")
    parser.add_argument("--self-test", action="store_true", help="Chạy bộ tự kiểm tra (Self-tests với error injection)")
    parser.add_argument("--verbose", action="store_true", help="In chi tiết từng dòng")
    return parser.parse_args()

class MatrixValidator:
    def __init__(self, trace_file, coverage_file, feat_catalog_file, tc_catalog_file, snapshot_root, evidence_root, verbose=False):
        self.trace_file = trace_file
        self.coverage_file = coverage_file
        self.feat_catalog_file = feat_catalog_file
        self.tc_catalog_file = tc_catalog_file
        self.snapshot_root = snapshot_root
        self.evidence_root = evidence_root
        self.verbose = verbose
        
        self.errors = []
        self.warnings = []
        self.cached_file_lines = {}
        self.cached_test_methods = {}
        
    def log_error(self, code, msg):
        self.errors.append(f"[{code}] {msg}")

    def log_warn(self, code, msg):
        self.warnings.append(f"[{code}] {msg}")

    def load_catalogs(self):
        if not os.path.exists(self.feat_catalog_file):
            self.log_error("CATALOG_MISSING", f"Không tìm thấy file: {self.feat_catalog_file}")
            return {}, {}
        if not os.path.exists(self.tc_catalog_file):
            self.log_error("CATALOG_MISSING", f"Không tìm thấy file: {self.tc_catalog_file}")
            return {}, {}
            
        with open(self.feat_catalog_file, 'r', encoding='utf-8') as f:
            feat_cat = {r['id']: r['title'] for r in csv.DictReader(f)}
        with open(self.tc_catalog_file, 'r', encoding='utf-8') as f:
            tc_cat = {r['id']: r['title'] for r in csv.DictReader(f)}
        return feat_cat, tc_cat

    def get_file_lines(self, rel_path):
        if rel_path in self.cached_file_lines:
            return self.cached_file_lines[rel_path]
        
        p_snap = os.path.join(self.snapshot_root, rel_path)
        p_evid = os.path.join(self.evidence_root, rel_path)
        
        full_path = None
        if os.path.exists(p_snap):
            full_path = p_snap
        elif os.path.exists(p_evid):
            full_path = p_evid
            
        if not full_path:
            return -1
            
        try:
            with open(full_path, 'r', encoding='utf-8', errors='replace') as f:
                lines = len(f.readlines())
                self.cached_file_lines[rel_path] = lines
                return lines
        except Exception:
            return -1

    def verify_ref(self, ref_str, is_evidence=False, fid="", field=""):
        ref_str = ref_str.strip()
        if not ref_str or ref_str in ('NONE', 'PENDING') or ref_str.startswith('PENDING:'):
            return True
            
        parts = ref_str.split(':')
        file_part = parts[0]
        anchor_part = ':'.join(parts[1:]) if len(parts) > 1 else None
        
        max_lines = self.get_file_lines(file_part)
        if max_lines < 0:
            self.log_error("FILE_NOT_FOUND", f"{fid} {field}: File không tồn tại '{file_part}'")
            return False
            
        if not anchor_part:
            return True
            
        if anchor_part.isdigit():
            line_num = int(anchor_part)
            if line_num < 1 or line_num > max_lines:
                self.log_error("LINE_OUT_OF_RANGE", f"{fid} {field}: Dòng {line_num} vượt chiều dài file {file_part} (max {max_lines})")
                return False
            return True
            
        # Kiểm tra anchor dạng string / method name
        p_snap = os.path.join(self.snapshot_root, file_part)
        p_evid = os.path.join(self.evidence_root, file_part)
        full_path = p_snap if os.path.exists(p_snap) else p_evid
        
        with open(full_path, 'r', encoding='utf-8', errors='replace') as f:
            content = f.read()
            if anchor_part not in content:
                self.log_error("ANCHOR_ABSENT", f"{fid} {field}: Method/Anchor '{anchor_part}' không tìm thấy trong '{file_part}'")
                return False
                
        return True

    def validate(self):
        feat_cat, tc_cat = self.load_catalogs()
        if self.errors:
            return False
            
        if not os.path.exists(self.trace_file):
            self.log_error("FILE_MISSING", f"Không tìm thấy file: {self.trace_file}")
            return False
        if not os.path.exists(self.coverage_file):
            self.log_error("FILE_MISSING", f"Không tìm thấy file: {self.coverage_file}")
            return False
            
        # 1. Kiểm tra B-FEATURE-TRACE.csv
        with open(self.trace_file, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            trace_rows = list(reader)
            headers = reader.fieldnames
            
        expected_trace_cols = [
            'feature_id', 'feature_name', 'test_id', 'module', 'actor_scope',
            'ui_route', 'api', 'service_schema', 'implementation_state', 'evidence_state',
            'owner_ticket', 'gap', 'acceptance_evidence_needed', 'source_refs', 'evidence_refs', 'mapping_note'
        ]
        
        for col in expected_trace_cols:
            if col not in headers:
                self.log_error("HEADER_MISSING", f"B-FEATURE-TRACE.csv thiếu cột bắt buộc: '{col}'")
                
        if len(trace_rows) != 144:
            self.log_error("ROW_COUNT_MISMATCH", f"B-FEATURE-TRACE.csv có {len(trace_rows)} dòng (yêu cầu đúng 144)")

        trace_feats = set()
        trace_to_tcs = defaultdict(list)
        
        valid_impl_states = {'PRESENT', 'PARTIAL', 'ABSENT'}
        valid_ev_states = {'HISTORICAL_LIVE', 'UNIT_MOCK', 'HISTORICAL_BUILD', 'STATIC_ONLY', 'PENDING'}
        
        for r in trace_rows:
            fid = r['feature_id']
            trace_feats.add(fid)
            
            # Khớp catalog feature_id và feature_name
            if fid not in feat_cat:
                self.log_error("FEAT_ID_UNKNOWN", f"feature_id '{fid}' không có trong C-FEATURE-CATALOG.csv")
            else:
                expected_title = feat_cat[fid]
                actual_title = r.get('feature_name', '')
                if actual_title != expected_title:
                    self.log_error("FEAT_NAME_MISMATCH", f"{fid}: feature_name '{actual_title}' không khớp catalog '{expected_title}'")
                    
            # Trạng thái hiện thực & bằng chứng
            impl = r.get('implementation_state', '')
            ev_st = r.get('evidence_state', '')
            if impl not in valid_impl_states:
                self.log_error("INVALID_STATE", f"{fid}: implementation_state không hợp lệ '{impl}'")
            if ev_st not in valid_ev_states:
                self.log_error("INVALID_STATE", f"{fid}: evidence_state không hợp lệ '{ev_st}'")
                
            # Kiểm tra đặc biệt FEAT-M11-10 không được phép là PRESENT
            if fid == 'FEAT-M11-10' and impl == 'PRESENT':
                self.log_error("PREMATURE_PROMOTION", f"FEAT-M11-10 không được phép đặt là PRESENT khi chưa có Java API mẫu")
                
            # HISTORICAL_BUILD không được trỏ test method source
            if ev_st == 'HISTORICAL_BUILD':
                e_refs = r.get('evidence_refs', '')
                if 'src/test' in e_refs:
                    self.log_error("INVALID_EVIDENCE_TYPE", f"{fid}: HISTORICAL_BUILD không được trỏ vào source file test '{e_refs}'")
                    
            # Kiểm tra source_refs
            for s in r.get('source_refs', '').split(';'):
                if s.strip():
                    self.verify_ref(s.strip(), is_evidence=False, fid=fid, field='source_refs')
                    
            # Kiểm tra evidence_refs
            for e in r.get('evidence_refs', '').split(';'):
                if e.strip():
                    self.verify_ref(e.strip(), is_evidence=True, fid=fid, field='evidence_refs')
                    
            # Ghi nhận mapping TC
            for tid in r.get('test_id', '').split(';'):
                tid = tid.strip()
                if tid and tid != 'GAP_TEST_MISSING' and not tid.startswith('GAP'):
                    trace_to_tcs[fid].append(tid)

        # 2. Kiểm tra B-TC-COVERAGE.csv
        with open(self.coverage_file, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            cov_rows = list(reader)
            cov_headers = reader.fieldnames

        expected_cov_cols = ['test_id', 'module', 'test_name', 'actor', 'mapped_feature_ids', 'coverage_status', 'justification']
        for col in expected_cov_cols:
            if col not in cov_headers:
                self.log_error("HEADER_MISSING", f"B-TC-COVERAGE.csv thiếu cột bắt buộc: '{col}'")

        if len(cov_rows) != 144:
            self.log_error("ROW_COUNT_MISMATCH", f"B-TC-COVERAGE.csv có {len(cov_rows)} dòng (yêu cầu đúng 144)")

        cov_tcs = set()
        tc_to_feats = defaultdict(list)
        
        for r in cov_rows:
            tid = r['test_id']
            cov_tcs.add(tid)
            
            # Khớp catalog test_id và test_name
            if tid not in tc_cat:
                self.log_error("TC_ID_UNKNOWN", f"test_id '{tid}' không có trong C-TEST-CATALOG.csv")
            else:
                expected_tname = tc_cat[tid]
                actual_tname = r.get('test_name', '')
                if actual_tname != expected_tname:
                    self.log_error("TC_NAME_MISMATCH", f"{tid}: test_name '{actual_tname}' không khớp catalog '{expected_tname}'")

            # Ghi nhận mapping FEATs
            mfids = r.get('mapped_feature_ids', '')
            if mfids != 'UNMAPPED' and mfids != 'GAP':
                for fid in mfids.split(';'):
                    fid = fid.strip()
                    if fid:
                        tc_to_feats[tid].append(fid)

        # 3. Kiểm tra tính nhất quán hai chiều (Two-way mapping consistency)
        for fid, tids in trace_to_tcs.items():
            for tid in tids:
                if fid not in tc_to_feats.get(tid, []):
                    self.log_error("ASYMMETRIC_MAPPING", f"{fid} trỏ {tid}, nhưng {tid} trong B-TC-COVERAGE không chứa {fid}")

        for tid, fids in tc_to_feats.items():
            for fid in fids:
                if tid not in trace_to_tcs.get(fid, []):
                    self.log_error("ASYMMETRIC_MAPPING", f"{tid} bao phủ {fid}, nhưng {fid} trong B-FEATURE-TRACE không liệt kê {tid}")

        return len(self.errors) == 0

def run_self_tests(args):
    print("\n" + "="*70)
    print("CHẠY BỘ TỰ KIỂM TRA (SELF-TESTS: ERROR INJECTION & SENSITIVITY CHECK)")
    print("="*70)
    
    # Chuẩn bị file tạm cho self-test
    script_dir = os.path.dirname(os.path.abspath(__file__))
    temp_trace = os.path.join(script_dir, "_temp_self_test_trace.csv")
    temp_cov = os.path.join(script_dir, "_temp_self_test_cov.csv")
    
    with open(args.trace, 'r', encoding='utf-8') as f:
        orig_trace = list(csv.DictReader(f))
    with open(args.coverage, 'r', encoding='utf-8') as f:
        orig_cov = list(csv.DictReader(f))

    def write_temp(t_rows, c_rows):
        with open(temp_trace, 'w', encoding='utf-8', newline='') as f:
            w = csv.DictWriter(f, fieldnames=list(t_rows[0].keys()))
            w.writeheader()
            w.writerows(t_rows)
        with open(temp_cov, 'w', encoding='utf-8', newline='') as f:
            w = csv.DictWriter(f, fieldnames=list(c_rows[0].keys()))
            w.writeheader()
            w.writerows(c_rows)

    self_test_results = []
    
    try:
        # Self-Test 1: feature_name bị sửa khác catalog -> Phải FAIL FEAT_NAME_MISMATCH
        test_rows = [dict(r) for r in orig_trace]
        test_rows[0]['feature_name'] = "Tên bị sửa sai khác Catalog"
        write_temp(test_rows, orig_cov)
        v = MatrixValidator(temp_trace, temp_cov, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        passed = not v.validate() and any("FEAT_NAME_MISMATCH" in e for e in v.errors)
        self_test_results.append(("Self-Test 1: Phát hiện sai feature_name so với Catalog", passed))

        # Self-Test 2: method anchor không tồn tại -> Phải FAIL ANCHOR_ABSENT
        test_rows = [dict(r) for r in orig_trace]
        test_rows[1]['evidence_refs'] = "backend/src/test/java/vn/edu/thptphanvanhon/backend/DatabaseSafetyGuardTest.java:methodKhongTonTai"
        write_temp(test_rows, orig_cov)
        v = MatrixValidator(temp_trace, temp_cov, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        passed = not v.validate() and any("ANCHOR_ABSENT" in e for e in v.errors)
        self_test_results.append(("Self-Test 2: Phát hiện method anchor không tồn tại (ANCHOR_ABSENT)", passed))

        # Self-Test 3: số dòng vượt chiều dài file -> Phải FAIL LINE_OUT_OF_RANGE
        test_rows = [dict(r) for r in orig_trace]
        test_rows[12]['source_refs'] = "backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/ScopedAuthorizationService.java:999"
        write_temp(test_rows, orig_cov)
        v = MatrixValidator(temp_trace, temp_cov, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        passed = not v.validate() and any("LINE_OUT_OF_RANGE" in e for e in v.errors)
        self_test_results.append(("Self-Test 3: Phát hiện số dòng vượt chiều dài file (LINE_OUT_OF_RANGE)", passed))

        # Self-Test 4: Coverage không đối xứng -> Phải FAIL ASYMMETRIC_MAPPING
        test_cov = [dict(r) for r in orig_cov]
        test_cov[0]['mapped_feature_ids'] = "FEAT-M99-99"
        write_temp(orig_trace, test_cov)
        v = MatrixValidator(temp_trace, temp_cov, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        passed = not v.validate() and any("ASYMMETRIC_MAPPING" in e for e in v.errors)
        self_test_results.append(("Self-Test 4: Phát hiện coverage không đối xứng (ASYMMETRIC_MAPPING)", passed))

    finally:
        if os.path.exists(temp_trace):
            os.remove(temp_trace)
        if os.path.exists(temp_cov):
            os.remove(temp_cov)

    print("\nKết quả Self-Tests:")
    all_self_passed = True
    for name, res in self_test_results:
        status = "PASSED (Đã phát hiện và bắt lỗi chính xác)" if res else "FAILED (Không bắt được lỗi)"
        print(f"  - {name}: {status}")
        if not res:
            all_self_passed = False
            
    return all_self_passed

def main():
    args = parse_args()
    
    print("="*70)
    print("B-VALIDATE (Revision R2) — KIỂM TRA ĐỐI SOÁT MA TRẬN VÀ TEST COVERAGE")
    print(f"Baseline Snapshot: {args.snapshot_root}")
    print(f"Evidence Root:     {args.evidence_root}")
    print(f"Trace Matrix:      {args.trace}")
    print(f"TC Coverage:       {args.coverage}")
    print("="*70)
    
    if args.self_test:
        self_ok = run_self_tests(args)
        if not self_ok:
            print("\n[LỖI] Một hoặc nhiều ca self-test thất bại!")
            sys.exit(1)
        print("\n=> TOÀN BỘ SELF-TESTS ĐÃ VƯỢT QUA.")
        print("="*70)

    validator = MatrixValidator(
        trace_file=args.trace,
        coverage_file=args.coverage,
        feat_catalog_file=args.feat_catalog,
        tc_catalog_file=args.tc_catalog,
        snapshot_root=args.snapshot_root,
        evidence_root=args.evidence_root,
        verbose=args.verbose
    )
    
    success = validator.validate()
    
    print(f"\nKẾT QUẢ ĐỐI SOÁT CHÍNH THỨC:")
    print(f"- Tổng số lỗi (Errors):      {len(validator.errors)}")
    print(f"- Tổng số cảnh báo (Warns):  {len(validator.warnings)}")
    
    if validator.errors:
        print("\nDANH SÁCH LỖI PHÁT HIỆN:")
        for err in validator.errors:
            print(f"  [X] {err}")
        print("\nKẾT LUẬN: VALIDATION FAILED!")
        sys.exit(1)
    else:
        print("\nKẾT LUẬN: VALIDATION PASSED 100%! Không phát hiện lỗi tham chiếu hay sai lệch danh mục.")
        sys.exit(0)

if __name__ == "__main__":
    main()
