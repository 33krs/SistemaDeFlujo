import { useState } from 'react';
import type { useRequestList } from '../hooks/useRequestList';
import { STATUS_LABEL, type RequestItem } from '../lib/requests';
import { Attachments } from './Attachments';
import { RequestDetail } from './RequestDetail';
import { Timeline } from './Timeline';

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  approved: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
  escalated: 'bg-red-100 text-red-700',
};

interface RequestListProps {
  list: ReturnType<typeof useRequestList>;
  emptyMessage: string;
}

export function RequestList({ list, emptyMessage }: RequestListProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  if (list.loading) return <p>Cargando...</p>;

  return (
    <div className="space-y-4">
      {list.error && <p className="text-red-500 text-sm">{list.error}</p>}
      {list.items.map((request) => (
        <RequestCard
          key={request.id}
          request={request}
          open={openId === request.id}
          onToggle={() => setOpenId(openId === request.id ? null : request.id)}
          onChanged={list.reload}
        />
      ))}
      {!list.error && list.items.length === 0 && <p className="text-sm text-slate-500">{emptyMessage}</p>}
      {list.items.length < list.total && (
        <button
          onClick={list.loadMore}
          disabled={list.loadingMore}
          className="w-full text-sm text-blue-600 hover:text-blue-700 font-medium py-2 disabled:opacity-50"
        >
          {list.loadingMore ? 'Cargando...' : `Cargar más (${list.items.length} de ${list.total})`}
        </button>
      )}
    </div>
  );
}

interface RequestCardProps {
  request: RequestItem;
  open: boolean;
  onToggle: () => void;
  onChanged: () => void;
}

function RequestCard({ request, open, onToggle, onChanged }: RequestCardProps) {
  const isExpense = request.type === 'expense';

  return (
    <div className="border rounded-xl p-4 bg-slate-50/50">
      <button type="button" aria-expanded={open} onClick={onToggle} className="w-full flex justify-between items-center text-left">
        <span className="flex items-center space-x-4">
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${isExpense ? 'bg-indigo-100 text-indigo-700' : 'bg-purple-100 text-purple-700'}`}>
            {isExpense ? 'Rendición' : 'Vacaciones'}
          </span>
          {request.requester && <span className="font-medium text-slate-900">{request.requester.name}</span>}
          <span className="text-sm text-slate-500">{new Date(request.createdAt).toLocaleDateString()}</span>
        </span>
        <span className={`font-medium text-xs px-2 py-1 rounded-full uppercase ${STATUS_STYLE[request.status] ?? 'bg-slate-200 text-slate-700'}`}>
          {STATUS_LABEL[request.status] ?? request.status}
        </span>
      </button>

      {open && (
        <div className="mt-4 pt-4 border-t border-slate-200">
          <RequestDetail type={request.type} data={request.data} />
          <h4 className="text-sm font-semibold text-slate-700 mb-2">Flujo de Aprobación</h4>
          <Timeline steps={request.steps} onSignSuccess={onChanged} />
          <Attachments requestId={request.id} requesterId={request.requesterId} />
        </div>
      )}
    </div>
  );
}
