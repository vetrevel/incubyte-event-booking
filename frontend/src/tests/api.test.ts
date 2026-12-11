import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, register } from '../api/auth';
import {
  ApiError,
  apiRequest,
  configureApiClient,
  resetApiClientConfig,
} from '../api/client';
import { bookEvent, listEvents, searchEvents } from '../api/events';

describe('E0 — API client and typed endpoints', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    resetApiClientConfig();
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetApiClientConfig();
  });

  it('adds Authorization Bearer header and JSON Content-Type when configured with a token', async () => {
    configureApiClient({ getToken: () => 'jwt-token-123' });
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const data = await apiRequest<{ ok: boolean }>('/api/test', {
      method: 'POST',
      body: { hello: 'world' },
    });

    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/test');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer jwt-token-123');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(init?.body).toBe(JSON.stringify({ hello: 'world' }));
  });

  it('parses { error: { code, message } } responses into ApiError', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: 'CONFLICT',
            message: 'An account with this email already exists',
          },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(
      register({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'Password123!',
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'CONFLICT',
      message: 'An account with this email already exists',
    });
  });

  it('handles HTTP 204 No Content without trying to parse JSON', async () => {
    const jsonSpy = vi.fn();
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 204,
      json: jsonSpy,
    } as unknown as Response);

    const result = await apiRequest<void>('/api/events/1', { method: 'DELETE' });

    expect(result).toBeUndefined();
    expect(jsonSpy).not.toHaveBeenCalled();
  });

  it('turns network failures into ApiError with NETWORK_ERROR code', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    let caught: unknown;
    try {
      await listEvents();
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect(caught).toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('invokes onUnauthorized callback and throws ApiError on 401 responses', async () => {
    const onUnauthorized = vi.fn();
    configureApiClient({
      getToken: () => 'expired-token',
      onUnauthorized,
    });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(listEvents()).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Invalid or expired token',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('calls login, searchEvents, and bookEvent with expected paths and payloads', async () => {
    configureApiClient({ getToken: () => 'user-token' });

    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            token: 'new-jwt',
            user: {
              id: 'u-1',
              name: 'User',
              email: 'u@example.com',
              role: 'USER',
              createdAt: '2030-01-01T00:00:00.000Z',
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [] }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            booking: {
              id: 'b-1',
              eventId: 'evt-1',
              tickets: 2,
              unitPrice: 500,
              totalPrice: 1000,
              bookedAt: '2030-01-01T00:00:00.000Z',
              status: 'confirmed',
            },
          }),
          { status: 201 },
        ),
      );

    const auth = await login({ email: 'u@example.com', password: 'Password123!' });
    expect(auth.token).toBe('new-jwt');

    await searchEvents({
      name: 'Rock',
      category: 'concert',
      startDate: '2030-06-01',
      minPrice: 100,
    });
    expect(fetchMock.mock.calls[1][0]).toBe(
      '/api/events/search?name=Rock&category=concert&startDate=2030-06-01&minPrice=100',
    );

    const booked = await bookEvent('evt-1', 2);
    expect(booked.booking.id).toBe('b-1');
    expect(fetchMock.mock.calls[2][0]).toBe('/api/events/evt-1/book');
    expect(fetchMock.mock.calls[2][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[2][1]?.body).toBe(JSON.stringify({ tickets: 2 }));
  });
});
