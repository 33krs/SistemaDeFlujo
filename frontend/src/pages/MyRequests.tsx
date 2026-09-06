import { useState, useEffect } from 'react';
import { FileText } from 'lucide-react';
import { Timeline } from '../components/Timeline';
import { Attachments } from '../components/Attachments';
import { apiFetch } from '../lib/api';

interface Step {
  id: string;
  approverRole: string;
  status: string;
  signedAt: string | null;
  comments?: string | null;
}

interface RequestItem {
  id: string;
  type: string;
  status: string;
  requesterId: string;
  createdAt: string;
  data: Record<string, unknown>;
  steps: Step[];
}

const PAGE_SIZE = 10;

export function MyRequests() {
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeReqId, setActiveReqId] = useState<string | null>(null);

  const fetchMine = async (skip = 0) => {
    try {
      const data = await apiFetch(`/requests/mine?skip=${skip}&take=${PAGE_SIZE}`);
      setRequests((prev) => (skip === 0 ? data.items : [...prev, ...data.items]));
      setTotal(data.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchMine(0);
  }, []);

  const handleLoadMore = () => {
    setLoadingMore(true);
    fetchMine(requests.length);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Mis Solicitudes</h2>
        <p className="text-slate-500 text-sm mt-1">Solicitudes que has creado y su estado de aprobación.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        {loading ? (
          <p>Cargando...</p>
        ) : (
          <div className="space-y-4">
            {requests.map((req) => (
              <div key={req.id} className="border rounded-xl p-4 bg-slate-50/50">
                <div
                  className="flex justify-between items-center cursor-pointer"
                  onClick={() => setActiveReqId(activeReqId === req.id ? null : req.id)}
                >
                  <div className="flex items-center space-x-4">
                    <FileText size={16} className="text-slate-400" />
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${req.type === 'expense' ? 'bg-indigo-100 text-indigo-700' : 'bg-purple-100 text-purple-700'}`}
                    >
                      {req.type === 'expense' ? 'Rendición' : 'Vacaciones'}
                    </span>
                    <span className="text-sm text-slate-500">{new Date(req.createdAt).toLocaleDateString()}</span>
                  </div>
                  <span
                    className={`font-medium text-xs px-2 py-1 rounded-full ${
                      req.status === 'pending'
                        ? 'bg-amber-100 text-amber-700'
                        : req.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : req.status === 'rejected' || req.status === 'escalated'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {req.status.toUpperCase()}
                  </span>
                </div>

                {activeReqId === req.id && (
                  <div className="mt-4 pt-4 border-t border-slate-200">
                    <Timeline steps={req.steps} onSignSuccess={() => fetchMine(0)} />
                    <Attachments requestId={req.id} requesterId={req.requesterId} />
                  </div>
                )}
              </div>
            ))}
            {requests.length === 0 && <p className="text-sm text-slate-500">Aún no has creado solicitudes.</p>}
            {requests.length < total && (
              <button
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="w-full text-sm text-blue-600 hover:text-blue-700 font-medium py-2 disabled:opacity-50"
              >
                {loadingMore ? 'Cargando...' : `Cargar más (${requests.length} de ${total})`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
