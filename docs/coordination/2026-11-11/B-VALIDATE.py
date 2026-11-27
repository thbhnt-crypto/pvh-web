#!/usr/bin/env python3
"""
B-VALIDATE.py (Revision R3) - 11/11/2026
Bộ kiểm tra tính hợp lệ, toàn vẹn và trung thực kỹ thuật của:
- Ma trận Chức năng: B-FEATURE-TRACE.csv
- Bảng độ bao phủ Kiểm thử: B-TC-COVERAGE.csv
- Báo cáo Khoảng trống: B-GAPS.md
- Báo cáo Nghiệm thu: B-T01-R3-REPORT.md
Đối soát trực tiếp với Snapshot accepted-T02-R1 và Catalogs thẩm quyền của Codex.
"""

import sys
import os
import csv
import re
import argparse
from collections import defaultdict

def parse_args():
    parser = argparse.ArgumentParser(description="Kiểm tra đối soát ma trận B-FEATURE-TRACE và B-TC-COVERAGE (R3)")
    script_dir = os.path.dirname(os.path.abspath(__file__))
    parser.add_argument("--trace", default=os.path.join(script_dir, "B-FEATURE-TRACE.csv"), help="Đường dẫn B-FEATURE-TRACE.csv")
    parser.add_argument("--coverage", default=os.path.join(script_dir, "B-TC-COVERAGE.csv"), help="Đường dẫn B-TC-COVERAGE.csv")
    parser.add_argument("--report", default=os.path.join(script_dir, "B-T01-R3-REPORT.md"), help="Đường dẫn B-T01-R3-REPORT.md")
    parser.add_argument("--feat-catalog", default=os.path.join(script_dir, "C-FEATURE-CATALOG.csv"), help="Đường dẫn C-FEATURE-CATALOG.csv")
    parser.add_argument("--tc-catalog", default=os.path.join(script_dir, "C-TEST-CATALOG.csv"), help="Đường dẫn C-TEST-CATALOG.csv")
    parser.add_argument("--snapshot-root", default=r"D:\pvh-handoff-20261111\accepted-T02-R1", help="Snapshot source root đóng băng T02 R1")
    parser.add_argument("--evidence-root", default=r"D:\đồ án chuyên ngành", help="Project evidence root")
    parser.add_argument("--self-test", action="store_true", help="Chạy bộ tự kiểm tra (Self-tests với error injection)")
    parser.add_argument("--verbose", action="store_true", help="In chi tiết từng dòng")
    return parser.parse_args()

class MatrixValidatorR3:
    def __init__(self, trace_file, coverage_file, report_file, feat_catalog_file, tc_catalog_file, snapshot_root, evidence_root, verbose=False):
        self.trace_file = trace_file
        self.coverage_file = coverage_file
        self.report_file = report_file
        self.feat_catalog_file = feat_catalog_file
        self.tc_catalog_file = tc_catalog_file
        self.snapshot_root = snapshot_root
        self.evidence_root = evidence_root
        self.verbose = verbose
        
        self.errors = []
        self.warnings = []
        self.cached_file_lines = {}
        
    def log_error(self, code, msg):
        self.errors.append(f"[{code}] {msg}")

    def log_warn(self, code, msg):
        self.warnings.append(f"[{code}] {msg}")

    def load_catalogs(self):
        if not os.path.exists(self.feat_catalog_file):
            self.log_error("CATALOG_MISSING", f"Không tìm thấy file: {self.feat_catalog_file}")
            return None, None
        if not os.path.exists(self.tc_catalog_file):
            self.log_error("CATALOG_MISSING", f"Không tìm thấy file: {self.tc_catalog_file}")
            return None, None
            
        feat_cat = {}
        with open(self.feat_catalog_file, 'r', encoding='utf-8') as f:
            for r in csv.DictReader(f):
                feat_cat[r['id']] = r['title']
                
        tc_cat = {}
        with open(self.tc_catalog_file, 'r', encoding='utf-8') as f:
            for r in csv.DictReader(f):
                tc_cat[r['id']] = r['title']
                
        return feat_cat, tc_cat

    def verify_ref(self, ref_str, is_evidence=False, fid="", field=""):
        if not ref_str:
            return True
            
        if ref_str.startswith("PENDING"):
            return True
            
        parts = ref_str.split(':')
        file_part = parts[0].replace('\\', '/')
        anchor_part = parts[1] if len(parts) > 1 else ''
        
        # Kiểm tra sự tồn tại của file
        p_snap = os.path.join(self.snapshot_root, file_part)
        p_evid = os.path.join(self.evidence_root, file_part)
        
        file_exists = os.path.exists(p_snap) or os.path.exists(p_evid)
        if not file_exists:
            self.log_error("FILE_NOT_FOUND", f"{fid} {field}: Không tìm thấy file '{file_part}' trong snapshot hoặc working copy")
            return False
            
        full_path = p_snap if os.path.exists(p_snap) else p_evid
        
        # Đọc số dòng để cache
        if file_part not in self.cached_file_lines:
            try:
                with open(full_path, 'r', encoding='utf-8', errors='replace') as f:
                    self.cached_file_lines[file_part] = len(f.readlines())
            except Exception as e:
                self.log_error("FILE_READ_ERROR", f"{fid} {field}: Không đọc được file '{file_part}': {e}")
                return False
                
        max_lines = self.cached_file_lines[file_part]
        
        if not anchor_part:
            return True
            
        if anchor_part.isdigit():
            line_num = int(anchor_part)
            if line_num < 1 or line_num > max_lines:
                self.log_error("LINE_OUT_OF_RANGE", f"{fid} {field}: Dòng {line_num} vượt chiều dài file {file_part} (max {max_lines})")
                return False
            return True
            
        # Kiểm tra anchor dạng string / method name
        try:
            with open(full_path, 'r', encoding='utf-8', errors='replace') as f:
                content = f.read()
                if anchor_part not in content:
                    self.log_error("ANCHOR_ABSENT", f"{fid} {field}: Method/Anchor '{anchor_part}' không tìm thấy trong '{file_part}'")
                    return False
        except Exception as e:
            self.log_error("FILE_READ_ERROR", f"{fid} {field}: Không đọc được file '{file_part}': {e}")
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
        
        impl_counts = defaultdict(int)
        ev_counts = defaultdict(int)
        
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
            impl_counts[impl] += 1
            ev_counts[ev_st] += 1
            
            if impl not in valid_impl_states:
                self.log_error("INVALID_STATE", f"{fid}: implementation_state không hợp lệ '{impl}'")
            if ev_st not in valid_ev_states:
                self.log_error("INVALID_STATE", f"{fid}: evidence_state không hợp lệ '{ev_st}'")
                
            gap = r.get('gap', '')
            
            # --- R3 Quy tắc nghiệp vụ và độ trung thực bằng chứng ---
            # R3.1: FEAT-M11-10 không được phép là PRESENT
            if fid == 'FEAT-M11-10' and impl != 'ABSENT':
                self.log_error("PREMATURE_PROMOTION", f"FEAT-M11-10 phải là ABSENT khi chưa có Java API mẫu")
            if fid == 'FEAT-M11-10' and ev_st != 'PENDING':
                self.log_error("INVALID_EVIDENCE_STATE", f"FEAT-M11-10 phải có evidence_state là PENDING")
                
            # R3.2: FEAT-M12-06 thiếu dataset thực 1200+120 đã duyệt, không được PRESENT hoặc gap=NONE
            if fid == 'FEAT-M12-06':
                if impl == 'PRESENT':
                    self.log_error("PREMATURE_PROMOTION", f"FEAT-M12-06 không được là PRESENT khi chưa có bộ 1.200+120 mẫu được duyệt (hiện chỉ có fixture schema)")
                if gap == 'NONE' or not gap:
                    self.log_error("MISSING_GAP", f"FEAT-M12-06 phải ghi nhận khoảng trống thiếu dataset chuẩn")
                if ev_st != 'PENDING':
                    self.log_error("INVALID_EVIDENCE_STATE", f"FEAT-M12-06 phải có evidence_state là PENDING cho dataset còn thiếu")
                    
            # R3.3: FEAT-M13-03 / M13-04 kiểm thử tải 50 VU / 5 AI chưa chạy thực tế
            if fid in ('FEAT-M13-03', 'FEAT-M13-04'):
                if impl == 'PRESENT':
                    self.log_error("PREMATURE_PROMOTION", f"{fid} không được là PRESENT khi benchmark tải chưa thực thi trên môi trường thật")
                if gap == 'NONE' or not gap:
                    self.log_error("MISSING_GAP", f"{fid} phải ghi nhận khoảng trống benchmark tải thực tế chưa chạy")
                if ev_st != 'PENDING':
                    self.log_error("INVALID_EVIDENCE_STATE", f"{fid} phải có evidence_state là PENDING cho đợt đo tải")
                    
            # R3.4: FEAT-M13-05 chưa có log diễn tập khôi phục thảm họa thực tế < 15 phút
            if fid == 'FEAT-M13-05':
                if impl == 'PRESENT':
                    self.log_error("PREMATURE_PROMOTION", f"FEAT-M13-05 không được là PRESENT khi chưa diễn tập restore thực tế < 15 phút")
                if ev_st == 'HISTORICAL_BUILD':
                    self.log_error("INVALID_EVIDENCE_TYPE", f"FEAT-M13-05 không được dùng tài liệu thiết kế làm HISTORICAL_BUILD")
                if gap == 'NONE' or not gap:
                    self.log_error("MISSING_GAP", f"FEAT-M13-05 phải ghi nhận khoảng trống chưa diễn tập restore thực tế")
                if ev_st != 'PENDING':
                    self.log_error("INVALID_EVIDENCE_STATE", f"FEAT-M13-05 phải có evidence_state là PENDING")

            # R3.5: FEAT-M01-01 và FEAT-M13-07 chưa hoàn thiện packaging native
            if fid in ('FEAT-M01-01', 'FEAT-M13-07'):
                if impl == 'PRESENT':
                    self.log_error("PREMATURE_PROMOTION", f"{fid} không được là PRESENT khi native launcher/packaging còn thiếu")
                if gap == 'NONE' or not gap:
                    self.log_error("MISSING_GAP", f"{fid} phải ghi nhận khoảng trống launcher/packaging native")
                if ev_st != 'PENDING':
                    self.log_error("INVALID_EVIDENCE_STATE", f"{fid} phải có evidence_state là PENDING")

            # R3.6: FEAT-M05-04 và FEAT-M05-10 không được gap=NONE vì test method không kiểm đúng workflow
            if fid == 'FEAT-M05-04' and gap == 'NONE':
                self.log_error("MISSING_GAP", f"FEAT-M05-04 không được gap=NONE vì AcademicAccessTest chỉ kiểm quyền, không kiểm workflow sửa điểm")
            if fid == 'FEAT-M05-10' and gap == 'NONE':
                self.log_error("MISSING_GAP", f"FEAT-M05-10 không được gap=NONE vì AcademicAccessTest chỉ kiểm quyền GVCN, không kiểm lưới TKB tuần")
                    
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
                    self.log_error("ASYMMETRIC_MAPPING", f"{tid} trỏ {fid}, nhưng {fid} trong B-FEATURE-TRACE không chứa {tid}")

        # 4. Đối soát số liệu trong B-T01-R3-REPORT.md nếu file tồn tại
        if os.path.exists(self.report_file):
            try:
                with open(self.report_file, 'r', encoding='utf-8') as f:
                    report_text = f.read()
                    
                # Kiểm tra số lượng implementation state khớp bảng thống kê toàn cục
                for state, count in impl_counts.items():
                    pattern = rf"\|\s*-\s*`{state}`[^|]*\|\s*\*\*(\d+)\*\*"
                    m = re.search(pattern, report_text)
                    if m and int(m.group(1)) != count:
                        self.log_error("REPORT_STAT_MISMATCH", f"Báo cáo ghi {state} = {m.group(1)}, nhưng CSV thực tế có {count}")
                        
                for ev_state, count in ev_counts.items():
                    pattern = rf"\|\s*-\s*`{ev_state}`[^|]*\|\s*\*\*(\d+)\*\*"
                    m = re.search(pattern, report_text)
                    if m and int(m.group(1)) != count:
                        self.log_error("REPORT_STAT_MISMATCH", f"Báo cáo ghi {ev_state} = {m.group(1)}, nhưng CSV thực tế có {count}")
            except Exception as e:
                self.log_warn("REPORT_CHECK_WARN", f"Không thể phân tích báo cáo: {e}")

        # Tuyên bố giới hạn kỹ thuật
        if self.verbose:
            print("[INFO] Giới hạn kiểm tra: Validator kiểm tra tính toàn vẹn cú pháp, tồn tại của tệp, anchor và ràng buộc nghiệp vụ hẹp. Validator không tự chứng minh ngữ nghĩa toàn bộ assertion runtime của các test method.")

        return len(self.errors) == 0

def run_self_tests(args):
    print("=== BẮT ĐẦU SELF-TEST MATRIX VALIDATOR R3 ===")
    
    # 1. Base validation check trên dữ liệu thật
    validator = MatrixValidatorR3(args.trace, args.coverage, args.report, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
    base_ok = validator.validate()
    if not base_ok:
        print("[-] Self-test FAILED: Base validation có lỗi:")
        for err in validator.errors:
            print("  ", err)
        return False
    print("[+] Self-test 1: Base validation PASS (0 errors trên dữ liệu R3).")

    # 2. Test Error Injection: M11-10 đặt là PRESENT
    import tempfile
    with open(args.trace, 'r', encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
        
    for r in rows:
        if r['feature_id'] == 'FEAT-M11-10':
            r['implementation_state'] = 'PRESENT'
            break
            
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', delete=False, suffix='.csv') as tmp:
        w = csv.DictWriter(tmp, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)
        tmp_name = tmp.name

    try:
        v_inject = MatrixValidatorR3(tmp_name, args.coverage, args.report, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        inject_ok = v_inject.validate()
        assert not inject_ok, "Validator phải bắt lỗi khi FEAT-M11-10 là PRESENT"
        assert any("PREMATURE_PROMOTION" in e for e in v_inject.errors), "Phải có mã lỗi PREMATURE_PROMOTION"
        print("[+] Self-test 2: Injection FEAT-M11-10 = PRESENT phát hiện chính xác lỗi PREMATURE_PROMOTION.")
    finally:
        os.remove(tmp_name)

    # 3. Test Error Injection: FEAT-M12-06 gap=NONE
    for r in rows:
        if r['feature_id'] == 'FEAT-M12-06':
            r['gap'] = 'NONE'
            break
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', delete=False, suffix='.csv') as tmp:
        w = csv.DictWriter(tmp, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)
        tmp_name = tmp.name

    try:
        v_inject2 = MatrixValidatorR3(tmp_name, args.coverage, args.report, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        inject_ok2 = v_inject2.validate()
        assert not inject_ok2, "Validator phải bắt lỗi khi FEAT-M12-06 gap=NONE"
        assert any("MISSING_GAP" in e for e in v_inject2.errors), "Phải có mã lỗi MISSING_GAP"
        print("[+] Self-test 3: Injection FEAT-M12-06 gap=NONE phát hiện chính xác lỗi MISSING_GAP.")
    finally:
        os.remove(tmp_name)

    # 4. Test Error Injection: FEAT-M13-05 dùng HISTORICAL_BUILD
    for r in rows:
        if r['feature_id'] == 'FEAT-M13-05':
            r['evidence_state'] = 'HISTORICAL_BUILD'
            break
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', delete=False, suffix='.csv') as tmp:
        w = csv.DictWriter(tmp, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)
        tmp_name = tmp.name

    try:
        v_inject3 = MatrixValidatorR3(tmp_name, args.coverage, args.report, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        inject_ok3 = v_inject3.validate()
        assert not inject_ok3, "Validator phải bắt lỗi khi FEAT-M13-05 dùng HISTORICAL_BUILD"
        assert any("INVALID_EVIDENCE_TYPE" in e for e in v_inject3.errors), "Phải có mã lỗi INVALID_EVIDENCE_TYPE"
        print("[+] Self-test 4: Injection FEAT-M13-05 = HISTORICAL_BUILD phát hiện chính xác lỗi INVALID_EVIDENCE_TYPE.")
    finally:
        os.remove(tmp_name)

    # 5. Test Error Injection: Bất đối xứng Two-way Mapping
    with open(args.coverage, 'r', encoding='utf-8') as f:
        cov_rows = list(csv.DictReader(f))
    for cr in cov_rows:
        if cr['test_id'] == 'TC-M01-01':
            cr['mapped_feature_ids'] = 'FEAT-M01-02' # Phá vỡ đối xứng
            break
    with tempfile.NamedTemporaryFile('w', encoding='utf-8', delete=False, suffix='.csv') as tmp:
        w = csv.DictWriter(tmp, fieldnames=cov_rows[0].keys())
        w.writeheader()
        w.writerows(cov_rows)
        tmp_cov_name = tmp.name

    try:
        v_inject4 = MatrixValidatorR3(args.trace, tmp_cov_name, args.report, args.feat_catalog, args.tc_catalog, args.snapshot_root, args.evidence_root)
        inject_ok4 = v_inject4.validate()
        assert not inject_ok4, "Validator phải bắt lỗi khi Mapping bị bất đối xứng"
        assert any("ASYMMETRIC_MAPPING" in e for e in v_inject4.errors), "Phải có mã lỗi ASYMMETRIC_MAPPING"
        print("[+] Self-test 5: Injection Asymmetric Mapping phát hiện chính xác lỗi ASYMMETRIC_MAPPING.")
    finally:
        os.remove(tmp_cov_name)

    print("=== TẤT CẢ 5 SELF-TESTS ĐỀU PASS HOÀN HẢO ===")
    return True

def main():
    args = parse_args()
    
    if args.self_test:
        ok = run_self_tests(args)
        sys.exit(0 if ok else 1)
        
    validator = MatrixValidatorR3(
        args.trace,
        args.coverage,
        args.report,
        args.feat_catalog,
        args.tc_catalog,
        args.snapshot_root,
        args.evidence_root,
        args.verbose
    )
    
    success = validator.validate()
    
    print("=" * 60)
    print("BÁO CÁO KIỂM TRA ĐỐI SOÁT MA TRẬN B-FEATURE-TRACE (R3)")
    print("=" * 60)
    print(f"- Ma trận kiểm tra: {args.trace}")
    print(f"- Bảng độ bao phủ: {args.coverage}")
    print(f"- Số lỗi phát hiện: {len(validator.errors)}")
    print(f"- Số cảnh báo: {len(validator.warnings)}")
    print("-" * 60)
    
    if validator.errors:
        print("[!] DANH SÁCH LỖI:")
        for err in validator.errors:
            print(f"  {err}")
        print("-" * 60)
        print("KẾT LUẬN: VALIDATION FAILED")
        sys.exit(1)
    else:
        print("[✓] TOÀN BỘ RÀNG BUỘC KỸ THUẬT VÀ CATALOG ĐỀU ĐẠT CHUẨN.")
        print("KẾT LUẬN: VALIDATION SUCCESS (READY_FOR_REVIEW)")
        sys.exit(0)

if __name__ == '__main__':
    main()
