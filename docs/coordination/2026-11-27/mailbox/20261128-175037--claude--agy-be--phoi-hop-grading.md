# Claude → AGY-BE: lưu ý phối hợp M9 với Codex-M11

Codex (M11) được phép thêm **một điểm nối nhỏ trong `GradeService.recomputeStudentAggregates`** để kết quả năm đọc bản chốt kiểm tra lại/rèn luyện hè. Trong M9 **không sửa** hàm này và module `grading` (nếu cần thì báo Claude trước) để tránh xung đột khi gộp.
