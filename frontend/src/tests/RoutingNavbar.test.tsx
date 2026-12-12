import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AUTH_STORAGE_KEY, AuthProvider } from '../context/AuthContext';

function seedSession(role: 'USER' | 'ADMIN', name: string) {
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({
      token: `${role.toLowerCase()}-jwt`,
      user: {
        id: `id-${role.toLowerCase()}`,
        name,
        email: `${role.toLowerCase()}@example.com`,
        role,
        createdAt: '2030-01-01T00:00:00.000Z',
      },
    }),
  );
}

function renderRoute(initialPath: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('E3 — Routing, guards and Navbar', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ events: [], bookings: [] }), {
          status: 200,
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('redirects unauthenticated users from / and /bookings to /login', async () => {
    const home = renderRoute('/');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    home.unmount();

    renderRoute('/bookings');
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('redirects authenticated users away from /login and /register to /', async () => {
    seedSession('USER', 'Regular User');

    const loginMount = renderRoute('/login');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Events' })).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('heading', { name: /sign in/i }),
    ).not.toBeInTheDocument();
    loginMount.unmount();

    renderRoute('/register');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Events' })).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('heading', { name: /create account/i }),
    ).not.toBeInTheDocument();
  });

  it('renders Navbar links without Admin for USER, shows placeholders, and blocks /admin', async () => {
    seedSession('USER', 'Priya Sharma');
    renderRoute('/admin');

    await waitFor(() => {
      expect(screen.getByText('Priya Sharma')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Events' })).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'My Bookings' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Admin' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/admin event management/i),
    ).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: 'My Bookings' }));
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { level: 1, name: /my bookings/i }),
      ).toBeInTheDocument();
    });
  });

  it('allows ADMIN to access /admin, toggles mobile menu, and logs out cleanly', async () => {
    const user = userEvent.setup();
    seedSession('ADMIN', 'Admin Owner');
    renderRoute('/admin');

    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: /admin event management/i,
        }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(/past events are not listed here/i),
    ).toBeInTheDocument();

    const toggleButton = screen.getByRole('button', {
      name: /toggle navigation/i,
    });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getAllByRole('button', { name: /logout/i })[0]);
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });
});
