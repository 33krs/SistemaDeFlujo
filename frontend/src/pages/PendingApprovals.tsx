import { RequestList } from '../components/RequestList';
import { useRequestList } from '../hooks/useRequestList';

export function PendingApprovals() {
  const list = useRequestList('/requests/pending');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Pendientes de mi aprobación</h2>
        <p className="text-slate-500 text-sm mt-1">Solicitudes que puedes firmar ahora.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <RequestList list={list} emptyMessage="No tienes solicitudes pendientes de aprobación." />
      </div>
    </div>
  );
}
