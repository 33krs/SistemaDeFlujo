import { RequestList } from '../components/RequestList';
import { useRequestList } from '../hooks/useRequestList';

export function MyRequests() {
  const list = useRequestList('/requests/mine');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Mis Solicitudes</h2>
        <p className="text-slate-500 text-sm mt-1">Solicitudes que has creado y su estado de aprobación.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <RequestList list={list} emptyMessage="Aún no has creado solicitudes." />
      </div>
    </div>
  );
}
