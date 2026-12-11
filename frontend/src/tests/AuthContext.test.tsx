import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientConfig } from '../api/client';
import { listEvents } from '../api/events';
import { AUTH_STORAGE_KEY, AuthProvider, useAuth } from '../context/AuthContext';

function AuthHarness() {
  const { user, token, isAuthenticated, isAdmin, login, register, logout } =
    useAuth();

  return (
    <div>
      <div data-testid="auth-status">
        {isAuthenticated ? `${user?.name}:${user?.role}:${token}` : 'anonymous'}
      </div>
      <div data-testid="is-admin">{isAdmin ? 'yes' : 'no'}</div>
      <button
        type="button"
        onClick={() =>
          void login({ email: 'user@example.com', password: 'Password123!' })
        }
      >
        Do Login
      </button>
      <button
        type="button"
        onClick={() =>
          void register({
            name: 'New User',
            email: 'new@example.com',
            password: 'Password123!',
          })
        }
      >
        Do Register
      </button>
      <button type="button" onClick={logout}>
        Do Logout
      </button>
    </div>
  );
}

describe('E1 — AuthContext', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    resetApiClientConfig();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    resetApiClientConfig();
  });

  it('persists login session across remount and clears on logout', async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: 'admin-jwt',
          user: {
            id: 'u-admin',
            name: 'Admin User',
            email: 'admin@example.com',
            role: 'ADMIN',
            createdAt: '2030-01-01T00:00:00.000Z',
          },
        }),
        { status: 200 },
      ),
    );

    const firstMount = render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous');
    await user.click(screen.getByRole('button', { name: 'Do Login' }));

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent(
        'Admin User:ADMIN:admin-jwt',
      );
    });
    expect(screen.getByTestId('is-admin')).toHaveTextContent('yes');
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toContain('admin-jwt');

    firstMount.unmount();

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    expect(screen.getByTestId('auth-status')).toHaveTextContent(
      'Admin User:ADMIN:admin-jwt',
    );
    expect(screen.getByTestId('is-admin')).toHaveTextContent('yes');

    await user.click(screen.getByRole('button', { name: 'Do Logout' }));
    expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous');
    expect(screen.getByTestId('is-admin')).toHaveTextContent('no');
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('ignores corrupt localStorage payloads safely', () => {
    localStorage.setItem(AUTH_STORAGE_KEY, '{not-valid-json');

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous');
    expect(screen.getByTestId('is-admin')).toHaveTextContent('no');
  });

  it('continues working when localStorage throws', async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('Storage disabled');
    });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token: 'reg-jwt',
          user: {
            id: 'u-reg',
            name: 'New User',
            email: 'new@example.com',
            role: 'USER',
            createdAt: '2030-01-01T00:00:00.000Z',
          },
        }),
        { status: 201 },
      ),
    );

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Do Register' }));
    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent(
        'New User:USER:reg-jwt',
      );
    });
    expect(screen.getByTestId('is-admin')).toHaveTextContent('no');

    await user.click(screen.getByRole('button', { name: 'Do Logout' }));
    expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous');
  });

  it('automatically logs out when an API call returns 401', async () => {
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        token: 'stale-jwt',
        user: {
          id: 'u-1',
          name: 'Regular User',
          email: 'user@example.com',
          role: 'USER',
          createdAt: '2030-01-01T00:00:00.000Z',
        },
      }),
    );

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>,
    );

    expect(screen.getByTestId('auth-status')).toHaveTextContent(
      'Regular User:USER:stale-jwt',
    );

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
        }),
        { status: 401 },
      ),
    );

    await act(async () => {
      await expect(listEvents()).rejects.toMatchObject({ status: 401 });
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous');
    });
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });
});
