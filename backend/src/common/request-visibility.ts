import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/current-user.decorator.js';
import { isDepartmentScoped } from './approval-eligibility.js';

// Roles that see every request in the company.
const COMPANY_WIDE_ROLES = ['gerencia', 'finanzas', 'rrhh'];

/** Requests the user may read: their own, the ones they act or acted on, or all for company-wide roles. */
export function visibleRequestsWhere(user: AuthUser): Prisma.RequestWhereInput {
  if (COMPANY_WIDE_ROLES.includes(user.role)) return {};

  const visible: Prisma.RequestWhereInput[] = [
    { requesterId: user.id },
    { steps: { some: { assignedTo: user.id } } },
    { steps: { some: { signatures: { some: { userId: user.id } } } } },
  ];
  if (isDepartmentScoped(user.role)) {
    visible.push({
      requester: { department: user.department },
      steps: { some: { approverRole: user.role } },
    });
  }
  return { OR: visible };
}
