/** Set at build time for the public demo, which exposes shared accounts on purpose. */
export const isDemoMode = () => import.meta.env.VITE_DEMO_MODE === 'true';

export const DEMO_PIN = '123456';

export const DEMO_ACCOUNTS = [
  { label: 'Colaborador', email: 'colaborador@empresa.com' },
  { label: 'Jefatura', email: 'jefatura@empresa.com' },
  { label: 'Gerencia', email: 'gerencia@empresa.com' },
  { label: 'Finanzas', email: 'finanzas@empresa.com' },
  { label: 'RRHH', email: 'rrhh@empresa.com' },
];
