import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { RequireAuth } from './components/RequireAuth';
import { Login } from './pages/Login';

function renderAuthFlow(initialPath: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<h1>Protected page</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('authentication flow', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('redirects an unauthenticated visitor to login', async () => {
    renderAuthFlow('/');

    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Protected page' })).toBeNull();
  });

  it('logs in and opens the protected route', async () => {
    const user = {
      id: 'user-1',
      name: 'Test User',
      email: 'user@example.com',
      role: 'jefatura',
      department: 'Operations',
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ accessToken: 'test-token', user }),
    });
    vi.stubGlobal('fetch', fetchMock);

    renderAuthFlow('/login');
    fireEvent.change(screen.getByPlaceholderText('nombre@empresa.com'), {
      target: { value: user.email },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(await screen.findByRole('heading', { name: 'Protected page' })).toBeTruthy();
    expect(localStorage.getItem('auth_token')).toBe('test-token');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/auth/login'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });
});
