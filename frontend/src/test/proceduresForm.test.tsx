import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { PublicProceduresForm } from '../components/public/PublicProceduresForm';
import { publicApi } from '../api/public';

vi.mock('../api/public', () => ({
  publicApi: {
    submitProcedure: vi.fn(),
    lookupProcedure: vi.fn(),
  },
}));

describe('PublicProceduresForm (React Hook Form & Honest States)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders both submission and lookup tabs', () => {
    render(<PublicProceduresForm />);
    expect(screen.getByText(/Nộp hồ sơ trực tuyến/i)).toBeInTheDocument();
    expect(screen.getByText(/Tra cứu tiến độ hồ sơ/i)).toBeInTheDocument();
  });

  it('shows validation errors when submitting empty required fields', async () => {
    render(<PublicProceduresForm />);

    const submitBtn = screen.getByRole('button', { name: /Xác nhận nộp hồ sơ/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Vui lòng nhập họ và tên/i)).toBeInTheDocument();
      expect(screen.getByText(/Vui lòng nhập số điện thoại/i)).toBeInTheDocument();
      expect(screen.getByText(/Vui lòng nhập lý do/i)).toBeInTheDocument();
    });

    expect(publicApi.submitProcedure).not.toHaveBeenCalled();
  });

  it('submits valid form data and displays issued secret request code', async () => {
    vi.mocked(publicApi.submitProcedure).mockResolvedValueOnce({
      requestCode: 'HS-202610-888',
      fullName: 'Trần Văn Nam',
      procedureType: 'XIN_CAP_BAN_SAO',
      status: 'PENDING',
      submittedAt: '2026-10-31',
    });

    render(<PublicProceduresForm />);

    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: Nguyễn Văn An/i), {
      target: { value: 'Trần Văn Nam' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: 0912345678/i), {
      target: { value: '0912345678' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Mô tả cụ thể mục đích xin cấp giấy tờ/i), {
      target: { value: 'Tôi xin cấp bản sao học bạ lớp 12 để làm hồ sơ xét tuyển đại học.' },
    });

    const submitBtn = screen.getByRole('button', { name: /Xác nhận nộp hồ sơ/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Nộp hồ sơ thành công/i)).toBeInTheDocument();
      expect(screen.getByText('HS-202610-888')).toBeInTheDocument();
    });
  });

  it('displays honest error message on backend failure without creating fake code', async () => {
    vi.mocked(publicApi.submitProcedure).mockRejectedValueOnce(
      new Error('Máy chủ đang bảo trì. Vui lòng thử lại sau.')
    );

    render(<PublicProceduresForm />);

    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: Nguyễn Văn An/i), {
      target: { value: 'Trần Văn Nam' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: 0912345678/i), {
      target: { value: '0912345678' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Mô tả cụ thể mục đích xin cấp giấy tờ/i), {
      target: { value: 'Xin cấp bản sao học bạ để nộp hồ sơ.' },
    });

    const submitBtn = screen.getByRole('button', { name: /Xác nhận nộp hồ sơ/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Lỗi khi nộp hồ sơ/i)).toBeInTheDocument();
      expect(screen.getByText(/Máy chủ đang bảo trì/i)).toBeInTheDocument();
    });

    // Verify no fake success is shown
    expect(screen.queryByText(/Nộp hồ sơ thành công/i)).not.toBeInTheDocument();
  });
});
