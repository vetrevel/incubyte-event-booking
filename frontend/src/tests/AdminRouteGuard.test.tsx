import { render, screen, waitFor } from '@testing-library/react';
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

function renderAdminRoute() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('F2 — AdminRoute guard (characterization, already passing)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ events: [] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('redirects unauthenticated users accessing /admin directly to /login', () => {
    renderAdminRoute();
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
  });

  it('redirects authenticated USER accessing /admin directly to /', async () => {
    seedSession('USER', 'Normal User');
    renderAdminRoute();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /upcoming events/i }),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('heading', { name: /admin event management/i }),
    ).not.toBeInTheDocument();
  });

  it('renders /admin for authenticated ADMIN users', async () => {
    seedSession('ADMIN', 'Admin User');
    renderAdminRoute();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /admin event management/i }),
      ).toBeInTheDocument();
    });
  });
});
