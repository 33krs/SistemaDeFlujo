/** Roles that can be a step in an approval chain. */
export const APPROVER_ROLES = ['jefatura', 'gerencia', 'finanzas', 'rrhh'] as const;

/** Roles a user can have. `colaborador` is a regular employee who only creates requests. */
export const USER_ROLES = [...APPROVER_ROLES, 'colaborador'] as const;
