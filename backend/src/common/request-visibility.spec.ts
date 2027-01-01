import { visibleRequestsWhere } from './request-visibility.js';

describe('visibleRequestsWhere', () => {
  it.each(['gerencia', 'finanzas', 'rrhh'])('does not filter for %s', (role) => {
    expect(visibleRequestsWhere({ id: 'u', role, department: 'x' })).toEqual({});
  });

  it('limits jefatura to their department and to requests they own or acted on', () => {
    const where = visibleRequestsWhere({ id: 'u', role: 'jefatura', department: 'Ops' });

    expect(where.OR).toContainEqual({ requesterId: 'u' });
    expect(where.OR).toContainEqual({
      requester: { department: 'Ops' },
      steps: { some: { approverRole: 'jefatura' } },
    });
  });

  it('gives any other role only what they own or acted on', () => {
    const where = visibleRequestsWhere({ id: 'u', role: 'colaborador', department: 'Ops' });

    expect(where.OR).toHaveLength(3);
  });
});
