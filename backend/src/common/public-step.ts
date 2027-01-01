import { Prisma } from '@prisma/client';

/** Approval step fields that may leave the API: the signature token stays in the database. */
export const PUBLIC_STEPS = {
  select: {
    id: true,
    requestId: true,
    stepOrder: true,
    approverRole: true,
    assignedTo: true,
    status: true,
    signedAt: true,
    comments: true,
  },
  orderBy: { stepOrder: 'asc' },
} satisfies Prisma.Request$stepsArgs;
