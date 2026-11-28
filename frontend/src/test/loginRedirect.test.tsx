import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LoginForm } from '../components/auth/LoginForm';
import { PrivateRoute } from '../components/auth/PrivateRoute';
import { resolveSafeRedirect } from '../features/ho-so/loginRedirectUtils';
import { libraryPath, resolveLegacyLibraryNextPath } from '../features/thu-vien/constants';
import { useAuth } from '../context/useAuth';
import type { Principal } from '../types/auth';

vi.mock('../context/useAuth', () => ({
  useAuth: vi.fn(),
}));

const mockStudent: Principal = {
  id: 13,
  username: 'student',
  email: 'student@demo.example.test',
  fullName: 'DEMO — student',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

function LocationProbe() {
  const loc = useLocation();
  return <div data-testid="location-probe">{`${loc.pathname}${loc.search}`}</div>;
}

describe('LoginForm ?redirect= & Open Redirect prevention (Part C)', () => {
  const mockLogin = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockLogin.mockResolvedValue(mockStudent);
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      status: 'unauthenticated',
      isLoading: false,
      isAuthenticated: false,
      mustChangePassword: false,
      error: null,
      login: mockLogin,
      logout: vi.fn(),
      refreshSession: vi.fn(),
      hasRole: () => false,
      hasAnyRole: () => false,
      hasPermission: () => false,
      isAdmin: false,
      isStaff: false,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('accepts valid internal paths and query strings in resolveSafeRedirect', () => {
    const targetCatalog = `${libraryPath('tra-cuu-truc-tuyen')}?q=toan`;
    expect(resolveSafeRedirect(`?redirect=${encodeURIComponent(targetCatalog)}`)).toBe(
      targetCatalog
    );
    expect(resolveSafeRedirect('?redirect=%2Fthu-vien-so%2Ftra-cuu-truc-tuyen%3Fq%3Dtoan')).toBe(
      '/thu-vien-so/tra-cuu-truc-tuyen?q=toan'
    );
    expect(resolveSafeRedirect('?redirect=%2Fportal%2Fso-diem%3Ftab%3Dmine')).toBe('/portal/so-diem?tab=mine');
    expect(resolveSafeRedirect('?redirect=%2F')).toBe('/');
    expect(
      resolveSafeRedirect('', {
        pathname: libraryPath('sach-giao-khoa'),
        search: '?grade=12',
        hash: '#bo-thong-nhat',
      })
    ).toBe(`${libraryPath('sach-giao-khoa')}?grade=12#bo-thong-nhat`);
  });

  it('preserves query, hash, and news routes in resolveLegacyLibraryNextPath', () => {
    expect(
      resolveLegacyLibraryNextPath('?next=%2Fthu-vien-so%2Fsach-giao-khoa%3Fgrade%3D10')
    ).toBe('/thu-vien-so/sach-giao-khoa?grade=10');
    expect(
      resolveLegacyLibraryNextPath('?tiep=%2Fthu-vien-so%2Fdoc%2F43445%3Fpage%3D3')
    ).toBe('/thu-vien-so/doc-sach/43445?page=3');
    expect(
      resolveLegacyLibraryNextPath('?next=%2Fthu-vien-so%2Fhuong-dan%2Fmuon-doc%23muc-2')
    ).toBe('/thu-vien-so/huong-dan/muon-doc#muc-2');
    expect(
      resolveLegacyLibraryNextPath('?next=%2Fthu-vien-so%2Fdanh-muc%2Ftin-tuc-su-kien%3Fpage%3D2')
    ).toBe('/thu-vien-so/danh-muc/tin-tuc-su-kien?page=2');
  });

  it('appends ?redirect=<encoded> when PrivateRoute redirects unauthenticated deep link', () => {
    render(
      <MemoryRouter initialEntries={['/portal/so-diem?tab=conduct']}>
        <Routes>
          <Route
            path="/portal/so-diem"
            element={
              <PrivateRoute>
                <div>Protected</div>
              </PrivateRoute>
            }
          />
          <Route path="/login" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/login?redirect=%2Fportal%2Fso-diem%3Ftab%3Dconduct'
    );
  });

  it('rejects external URLs, protocol-relative URLs, schemes, backslashes, and /login loops', () => {
    expect(resolveSafeRedirect('?redirect=https%3A%2F%2Fevil.example%2Fphish')).toBe('/portal');
    expect(resolveSafeRedirect('?redirect=http%3A%2F%2F127.0.0.1%3A9999%2F')).toBe('/portal');
    expect(resolveSafeRedirect('?redirect=%2F%2Fevil.example')).toBe('/portal');
    expect(resolveSafeRedirect('?redirect=%2F%5Cevil.example')).toBe('/portal');
    expect(resolveSafeRedirect('?redirect=javascript%3Aalert(1)')).toBe('/portal');
    expect(resolveSafeRedirect('?redirect=evil.example%2Fportal')).toBe('/portal');
    expect(resolveSafeRedirect('?redirect=%2Flogin%3Fredirect%3D%2Fportal')).toBe('/portal');
  });

  it('navigates back to internal library page after login when ?redirect= is valid', async () => {
    const targetSgk = libraryPath('sach-giao-khoa');
    render(
      <MemoryRouter initialEntries={[`/login?redirect=${encodeURIComponent(targetSgk)}`]}>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/gv_toan/i), { target: { value: 'student' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập mật khẩu/i), { target: { value: 'Student@123' } });
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent(targetSgk);
    });
  });

  it('falls back safely to /portal when ?redirect= points to external site', async () => {
    render(
      <MemoryRouter initialEntries={['/login?redirect=https%3A%2F%2Fevil.example']}>
        <Routes>
          <Route path="/login" element={<LoginForm />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByPlaceholderText(/gv_toan/i), { target: { value: 'student' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập mật khẩu/i), { target: { value: 'Student@123' } });
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập/i }));

    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/portal');
    });
  });
});
