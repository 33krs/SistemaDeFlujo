import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RequestDetail } from './components/RequestDetail';
import { Timeline } from './components/Timeline';
import { PendingApprovals } from './pages/PendingApprovals';
import { AuthProvider } from './context/AuthContext';

const step = {
  id: 'step-1',
  approverRole: 'jefatura',
  status: 'pending',
  signedAt: null,
  canSign: true,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('RequestDetail', () => {
  it('describes an expense in words', () => {
    render(
      <RequestDetail
        type="expense"
        data={{ amount: 80000, description: 'Taxi al cliente', providerName: 'Taxis SpA', providerRut: '76.123.456-7' }}
      />,
    );

    expect(screen.getByText('$80.000')).toBeTruthy();
    expect(screen.getByText('Taxi al cliente')).toBeTruthy();
    expect(screen.getByText('Taxis SpA (76.123.456-7)')).toBeTruthy();
  });

  it('shows the dates and business days of a vacation', () => {
    render(<RequestDetail type="vacation" data={{ startDate: '2027-01-04', endDate: '2027-01-12', days: 7 }} />);

    expect(screen.getByText('04-01-2027 al 12-01-2027')).toBeTruthy();
    expect(screen.getByText('7 días hábiles')).toBeTruthy();
  });
});

describe('Timeline', () => {
  it('offers to sign only when the viewer is allowed to', () => {
    const { rerender } = render(<Timeline steps={[step]} onSignSuccess={() => {}} />);
    expect(screen.getByRole('button', { name: 'Firmar' })).toBeTruthy();

    rerender(<Timeline steps={[{ ...step, canSign: false }]} onSignSuccess={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Firmar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull();
  });
});

describe('PendingApprovals', () => {
  it('lists the requests waiting for the signed-in user', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const fetchMock = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => url.includes('/attachments') ? [] : ({
        total: 1,
        items: [
          {
            id: 'req-1',
            type: 'expense',
            status: 'pending',
            requesterId: 'u-2',
            requester: { name: 'Camila' },
            createdAt: '2027-01-04T12:00:00Z',
            data: { amount: 1000 },
            steps: [step],
          },
        ],
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <PendingApprovals />
      </AuthProvider>,
    );
    fireEvent.click(await screen.findByText('Camila'));

    expect(fetchMock.mock.calls[0][0]).toContain('/requests/pending');
    expect(screen.getByRole('button', { name: 'Firmar' })).toBeTruthy();
  });
});
