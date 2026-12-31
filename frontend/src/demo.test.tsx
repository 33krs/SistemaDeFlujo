import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Login } from './pages/Login';

function renderLogin() {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  render(
    <AuthProvider>
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    </AuthProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('demo access', () => {
  it('is not offered outside demo mode', () => {
    renderLogin();

    expect(screen.queryByRole('button', { name: 'Colaborador' })).toBeNull();
  });

  it('signs in with one click in demo mode', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ accessToken: 't', user: { id: 'u', name: 'n', email: 'e', role: 'r', department: 'd' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();

    fireEvent.click(screen.getByRole('button', { name: 'Jefatura' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: 'jefatura@empresa.com', pin: '123456' });
  });
});
