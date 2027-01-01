export interface Step {
  id: string;
  approverRole: string;
  status: string;
  signedAt: string | null;
  comments?: string | null;
  canSign?: boolean;
}

export interface RequestData {
  amount?: number;
  days?: number;
  description?: string;
  startDate?: string;
  endDate?: string;
  providerName?: string;
  providerRut?: string;
}

export interface RequestItem {
  id: string;
  type: string;
  status: string;
  requesterId: string;
  requester?: { name: string };
  createdAt: string;
  data: RequestData;
  steps: Step[];
}

export const STATUS_LABEL: Record<string, string> = {
  draft: 'Borrador',
  pending: 'Pendiente',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  escalated: 'Escalada',
};

export function formatMoney(amount: number) {
  return `$${amount.toLocaleString('es-CL')}`;
}

/** Formats a calendar date (YYYY-MM-DD) without moving it across time zones. */
export function formatDate(date: string) {
  return date.split('-').reverse().join('-');
}
