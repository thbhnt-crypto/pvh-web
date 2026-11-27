import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ApiClient } from '../api/client';
import { ApiError } from '../types/api';

describe('ApiClient (Foundation, Security & Problem Details Contract)', () => {
  let client: ApiClient;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    client = new ApiClient('/api/v1');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    document.cookie = '';
  });

  it('uses relative /api/v1 base path and credentials: "include"', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ success: true, data: { status: 'ok' } }),
    });
    globalThis.fetch = mockFetch;

    const result = await client.get<{ status: string }>('/test');

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledOptions] = mockFetch.mock.calls[0] as [string, RequestInit];

    // Assert relative path
    expect(calledUrl).toBe('/api/v1/test');
    expect(calledUrl).not.toContain('localhost:5000');
    expect(calledUrl).not.toContain('localhost:8080');

    // Assert HttpOnly cookies included
    expect(calledOptions.credentials).toBe('include');

    // Assert unwrapped response
    expect(result).toEqual({ status: 'ok' });
  });

  it('attaches X-XSRF-TOKEN header on mutating requests when cookie exists', async () => {
    document.cookie = 'XSRF-TOKEN=test-csrf-token-123; path=/';

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ success: true, data: { id: 1 } }),
    });
    globalThis.fetch = mockFetch;

    // Test POST
    await client.post('/submit', { name: 'test' });
    const [, postOptions] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect((postOptions.headers as Headers).get('X-XSRF-TOKEN')).toBe('test-csrf-token-123');

    // Test PUT
    await client.put('/update/1', { name: 'updated' });
    const [, putOptions] = mockFetch.mock.calls[1] as [string, RequestInit];
    expect((putOptions.headers as Headers).get('X-XSRF-TOKEN')).toBe('test-csrf-token-123');

    // Test DELETE
    await client.delete('/delete/1');
    const [, deleteOptions] = mockFetch.mock.calls[2] as [string, RequestInit];
    expect((deleteOptions.headers as Headers).get('X-XSRF-TOKEN')).toBe('test-csrf-token-123');
  });

  it('correctly parses RFC 7807/9457 application/problem+json 400 validation response', async () => {
    const problemDetailsPayload = {
      type: 'https://api.pvh.edu.vn/errors/validation-failed',
      title: 'Dữ liệu không hợp lệ',
      status: 400,
      detail: 'Họ và tên học sinh không được để trống; số điện thoại sai định dạng.',
      instance: '/api/v1/public/admin-requests',
      errors: {
        fullName: ['Họ và tên không được để trống'],
        phone: ['Số điện thoại phải gồm 10 hoặc 11 chữ số'],
      },
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      headers: new Headers({ 'content-type': 'application/problem+json' }),
      json: async () => problemDetailsPayload,
    });

    try {
      await client.post('/public/admin-requests', { fullName: '' });
      expect.fail('Should have thrown ApiError');
    } catch (err: unknown) {
      expect(err).toBeInstanceOf(ApiError);
      const apiErr = err as ApiError;
      expect(apiErr.status).toBe(400);
      expect(apiErr.title).toBe('Dữ liệu không hợp lệ');
      expect(apiErr.detail).toContain('Họ và tên học sinh không được để trống');
      expect(apiErr.errors).toEqual({
        fullName: ['Họ và tên không được để trống'],
        phone: ['Số điện thoại phải gồm 10 hoặc 11 chữ số'],
      });
    }
  });

  it('rejects 200 HTML response (such as Nginx SPA fallback to index.html)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/html; charset=UTF-8' }),
      text: async () => '<!doctype html><html><head><title>App</title></head></html>',
    });

    await expect(client.get('/public/articles')).rejects.toThrow(ApiError);
    await expect(client.get('/public/articles')).rejects.toMatchObject({
      status: 200,
      message: expect.stringContaining('Yêu cầu định dạng JSON'),
    });
  });

  it('rejects malformed JSON response with clear error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => {
        throw new SyntaxError('Unexpected token in JSON');
      },
    });

    await expect(client.get('/data')).rejects.toThrow(ApiError);
    await expect(client.get('/data')).rejects.toMatchObject({
      status: 200,
      message: 'Phản hồi từ máy chủ không đúng định dạng JSON hợp lệ.',
    });
  });

  it('explicitly supports legitimate 204 No Content without error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
    });

    const result = await client.delete<void>('/items/123');
    expect(result).toBeUndefined();
  });

  it('rejects business envelopes with success: false returned with HTTP 200', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: false,
        message: 'Tài khoản người dùng đã bị tạm khóa do nhập sai mật khẩu 5 lần.',
        errors: { account: 'Tài khoản bị khóa' },
      }),
    });

    await expect(client.post('/auth/check', {})).rejects.toThrow(ApiError);
    await expect(client.post('/auth/check', {})).rejects.toMatchObject({
      status: 200,
      message: 'Tài khoản người dùng đã bị tạm khóa do nhập sai mật khẩu 5 lần.',
      errors: { account: 'Tài khoản bị khóa' },
    });
  });

  it('throws typed ApiError with status and message on 403 Forbidden', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ status: 403, message: 'Bạn không có quyền truy cập.' }),
    });

    await expect(client.get('/admin/secret')).rejects.toThrow(ApiError);
    await expect(client.get('/admin/secret')).rejects.toMatchObject({
      status: 403,
      message: 'Bạn không có quyền truy cập.',
    });
  });

  it('handles network failure honestly without pretending success', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Failed to fetch'));

    await expect(client.get('/data')).rejects.toThrow(ApiError);
    await expect(client.get('/data')).rejects.toMatchObject({
      status: 0,
    });
  });

  it('retains records and page/size/totalElements/totalPages metadata when paginated request is made via getPaginated', async () => {
    const mockEnvelope = {
      success: true,
      data: [
        { id: 1, title: 'Bài viết 1' },
        { id: 2, title: 'Bài viết 2' },
      ],
      message: 'Lấy danh sách bài viết thành công',
      meta: {
        page: 1,
        size: 20,
        totalElements: 150,
        totalPages: 8,
      },
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => mockEnvelope,
    });

    const result = await client.getPaginated<{ id: number; title: string }>('/public/articles', {
      params: { page: 1, size: 20 },
    });

    // Assert records are retained in both data and items properties
    expect(result.data).toHaveLength(2);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toEqual({ id: 1, title: 'Bài viết 1' });
    expect(result.items[1]).toEqual({ id: 2, title: 'Bài viết 2' });

    // Assert pagination metadata matches DATA-AND-API standard
    expect(result.meta).toEqual({
      page: 1,
      size: 20,
      totalElements: 150,
      totalPages: 8,
    });
  });

  it('normalizes stringified or missing pagination metadata gracefully', async () => {
    const mockEnvelope = {
      success: true,
      data: [{ id: 10, name: 'Lớp 10A1' }],
      meta: {
        page: '2',
        size: '10',
        totalElements: '35',
      },
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => mockEnvelope,
    });

    const result = await client.requestPaginated<{ id: number; name: string }>('/classes', {
      params: { page: 2 },
    });

    expect(result.items).toHaveLength(1);
    expect(result.meta.page).toBe(2);
    expect(result.meta.size).toBe(10);
    expect(result.meta.totalElements).toBe(35);
    expect(result.meta.totalPages).toBe(4); // Computed Math.ceil(35 / 10)
  });

  it('preserves existing nonpaginated callers unwrapping data array without meta wrapping', async () => {
    const mockEnvelope = {
      success: true,
      data: [
        { id: 101, title: 'Thông báo 1' },
        { id: 102, title: 'Thông báo 2' },
      ],
      meta: {
        page: 1,
        size: 10,
        totalElements: 2,
        totalPages: 1,
      },
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => mockEnvelope,
    });

    // Standard client.get unwraps directly to Array for backward compatibility
    const articles = await client.get<Array<{ id: number; title: string }>>('/public/articles');

    expect(Array.isArray(articles)).toBe(true);
    expect(articles).toHaveLength(2);
    expect(articles[0].id).toBe(101);
  });
});
