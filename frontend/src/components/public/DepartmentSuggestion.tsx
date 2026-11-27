import { useState } from 'react';
import { Alert, Button, Space } from 'antd';
import { apiClient } from '../../api/client';
import { authApi } from '../../api/auth';
export function DepartmentSuggestion({ text }: { text: string }) {
  const [busy, setBusy] = useState(false); const [result, setResult] = useState<string>(); const [error, setError] = useState<string>();
  return <div style={{ margin: '12px 0' }}><Space wrap><Button disabled={text.trim().length < 3 || text.length > 1000} loading={busy} onClick={async () => { setBusy(true); setError(undefined); setResult(undefined); try { await authApi.getCsrf(); const answer = await apiClient.post<{ suggestion: string | null; refused: boolean }>('/public/ai/route', { text }); setResult(answer.refused || !answer.suggestion ? 'Chưa đủ độ tin cậy để gợi ý bộ phận.' : `Bộ phận gợi ý: ${answer.suggestion}. Bạn kiểm tra và tự chọn loại thủ tục trước khi gửi.`); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }}>Gợi ý bộ phận từ nội dung</Button><small>Chỉ gửi mô tả tình huống, không cần thông tin định danh.</small></Space>{result && <Alert type="info" message={result} />}{error && <Alert type="warning" message={error} />}</div>;
}
