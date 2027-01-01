import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthUser } from '../auth/current-user.decorator.js';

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

/** A step can be signed while it waits for its approver, including after it has been escalated. */
export const ACTIONABLE_STATUSES = ['pending', 'escalated'];

interface SignableStep {
  status: string;
  approverRole: string;
  assignedTo: string | null;
}

interface SignableRequest {
  requesterId: string;
  requesterDepartment: string;
}

/**
 * Why the user may not sign this step, or null when they may. Signing and every listing use this,
 * so the buttons a user sees never disagree with what the API accepts.
 */
export function signingDenial(user: AuthUser, step: SignableStep, request: SignableRequest): string | null {
  const notAllowed = 'No tienes permisos para firmar este paso de aprobación';

  if (request.requesterId === user.id) return 'No puedes aprobar ni rechazar tu propia solicitud';
  if (step.status === 'escalated' && user.role === ESCALATION_FALLBACK_ROLE) return null;
  if (step.assignedTo) return step.assignedTo === user.id ? null : notAllowed;
  if (step.approverRole !== user.role) return notAllowed;
  if (isDepartmentScoped(step.approverRole) && user.department !== request.requesterDepartment) {
    return 'Solo puedes aprobar solicitudes de tu propio departamento';
  }
  return null;
}

/** Database filter for the requests with a step the user can sign; mirrors `signingDenial`. */
export function awaitingSignatureWhere(user: AuthUser): Prisma.RequestWhereInput {
  const status = { in: ACTIONABLE_STATUSES };
  const byRole: Prisma.RequestWhereInput = {
    steps: { some: { status, assignedTo: null, approverRole: user.role } },
    ...(isDepartmentScoped(user.role) ? { requester: { department: user.department } } : {}),
  };
  const options: Prisma.RequestWhereInput[] = [{ steps: { some: { status, assignedTo: user.id } } }, byRole];
  if (user.role === ESCALATION_FALLBACK_ROLE) options.push({ steps: { some: { status: 'escalated' } } });

  return { requesterId: { not: user.id }, OR: options };
}
