import { PrismaService } from '../prisma/prisma.service.js';

// Roles cuya aprobación solo aplica dentro del propio departamento del solicitante
// (un "jefatura" solo debe poder aprobar/ser notificado por su propio equipo). El resto
// de los roles (gerencia, finanzas, rrhh) actúan a nivel de toda la empresa.
// Usado tanto por SignaturesService (autorización) como por NotificationsService (a quién avisar),
// para que ambas reglas nunca diverjan.
export const DEPARTMENT_SCOPED_ROLES = ['jefatura'];

// With no explicit reporting line in the model, gerencia unblocks escalated steps and
// takes over the ones nobody else is able to approve.
export const ESCALATION_FALLBACK_ROLE = 'gerencia';

export function isDepartmentScoped(role: string): boolean {
  return DEPARTMENT_SCOPED_ROLES.includes(role);
}

/** Usuarios habilitados para actuar sobre un paso con el rol y departamento del solicitante dados. */
export async function findEligibleApprovers(prisma: PrismaService, approverRole: string, requesterDepartment: string) {
  return prisma.user.findMany({
    where: isDepartmentScoped(approverRole)
      ? { role: approverRole, department: requesterDepartment }
      : { role: approverRole },
  });
}
