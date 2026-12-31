import { FileText, CheckCircle, Clock, AlertTriangle, Plus, X, Download } from "lucide-react";
import { useState, useEffect } from "react";
import { Timeline } from "../components/Timeline";
import { Attachments } from "../components/Attachments";
import { apiFetch, apiUpload, ApiError, downloadFile } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const EXPORT_ROLES = ['finanzas', 'rrhh', 'gerencia'];
const PAGE_SIZE = 10;

export function Dashboard() {
  const { user } = useAuth();
  const canExport = !!user && EXPORT_ROLES.includes(user.role);
  const [exportError, setExportError] = useState('');

  const handleExport = async (path: string, filename: string) => {
    try {
      setExportError('');
      await downloadFile(path, filename);
    } catch (e) {
      setExportError(e instanceof ApiError ? e.message : 'No se pudo generar el archivo');
    }
  };

  const [requests, setRequests] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<{ total: number; byStatus: Record<string, number> }>({ total: 0, byStatus: {} });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeReqId, setActiveReqId] = useState<string | null>(null);
  const [createError, setCreateError] = useState('');

  const [newReq, setNewReq] = useState({
    type: 'expense',
    amount: 0,
    description: '',
    providerRut: '',
    providerName: '',
    startDate: '',
    endDate: '',
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const fetchStats = async () => {
    try {
      const data = await apiFetch("/requests/stats");
      setStats(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchRequests = async (skip = 0) => {
    try {
      const data = await apiFetch(`/requests?skip=${skip}&take=${PAGE_SIZE}`);
      setRequests((prev) => (skip === 0 ? data.items : [...prev, ...data.items]));
      setTotal(data.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const refresh = () => {
    fetchStats();
    fetchRequests(0);
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleLoadMore = () => {
    setLoadingMore(true);
    fetchRequests(requests.length);
  };

  const handleCreate = async () => {
    try {
      setCreateError('');
      const data: Record<string, unknown> =
        newReq.type === 'vacation'
          ? { startDate: newReq.startDate, endDate: newReq.endDate, description: newReq.description }
          : { amount: newReq.amount, description: newReq.description };
      if (newReq.type === 'expense') {
        if (newReq.providerRut) data.providerRut = newReq.providerRut;
        if (newReq.providerName) data.providerName = newReq.providerName;
      }
      const created = await apiFetch("/requests", {
        method: 'POST',
        body: JSON.stringify({ type: newReq.type, data }),
      });

      if (receiptFile) {
        try {
          await apiUpload(`/requests/${created.id}/attachments`, receiptFile);
        } catch (e) {
          console.error('No se pudo subir el comprobante junto con la solicitud', e);
        }
      }

      setIsModalOpen(false);
      setNewReq({ type: 'expense', amount: 0, description: '', providerRut: '', providerName: '', startDate: '', endDate: '' });
      setReceiptFile(null);
      refresh();
    } catch (e) {
      setCreateError(e instanceof ApiError ? e.message : 'Error de conexión');
    }
  };

  const statCards = [
    { title: "Pendientes", value: stats.byStatus.pending ?? 0, icon: Clock, color: "text-amber-500", bg: "bg-amber-100" },
    { title: "Aprobadas", value: stats.byStatus.approved ?? 0, icon: CheckCircle, color: "text-emerald-500", bg: "bg-emerald-100" },
    { title: "Rechazadas/Escaladas", value: (stats.byStatus.rejected ?? 0) + (stats.byStatus.escalated ?? 0), icon: AlertTriangle, color: "text-red-500", bg: "bg-red-100" },
    { title: "Total Solicitudes", value: stats.total, icon: FileText, color: "text-blue-500", bg: "bg-blue-100" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Dashboard</h2>
          <p className="text-slate-500 text-sm mt-1">Resumen general del flujo de aprobaciones</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium shadow-sm transition-colors text-sm flex items-center space-x-2"
        >
          <Plus size={16} />
          <span>Nueva Solicitud</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, idx) => (
          <div key={idx} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
            <div className="flex items-center space-x-4">
              <div className={`p-3 rounded-xl ${stat.bg}`}>
                <stat.icon className={`w-6 h-6 ${stat.color}`} />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-500">{stat.title}</p>
                <p className="text-2xl font-bold text-slate-800">{stat.value}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {canExport && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h3 className="font-semibold text-slate-800 text-lg mb-1">Exportaciones</h3>
          <p className="text-slate-500 text-sm mb-4">Archivos generados a partir de las solicitudes aprobadas.</p>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => handleExport('/files/sii-csv', 'libro_compras_sii.csv')}
              className="flex items-center gap-2 text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg transition-colors"
            >
              <Download size={16} /> Libro de Compras SII (CSV)
            </button>
            <button
              onClick={() => handleExport('/files/previred-txt', 'vacaciones_previred.txt')}
              className="flex items-center gap-2 text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg transition-colors"
            >
              <Download size={16} /> Vacaciones Previred (TXT)
            </button>
          </div>
          {exportError && <p className="text-red-500 text-xs mt-3">{exportError}</p>}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <h3 className="font-semibold text-slate-800 text-lg mb-4">Solicitudes Recientes</h3>
        {loading ? <p>Cargando...</p> : (
          <div className="space-y-4">
            {requests.map((req: any) => (
              <div key={req.id} className="border rounded-xl p-4 bg-slate-50/50">
                <div
                  className="flex justify-between items-center cursor-pointer"
                  onClick={() => setActiveReqId(activeReqId === req.id ? null : req.id)}
                >
                  <div className="flex items-center space-x-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${req.type === 'expense' ? 'bg-indigo-100 text-indigo-700' : 'bg-purple-100 text-purple-700'}`}>
                      {req.type === 'expense' ? 'Rendición' : 'Vacaciones'}
                    </span>
                    <span className="font-medium text-slate-900">{req.requester?.name ?? req.id.split('-')[0]}</span>
                    <span className="text-sm text-slate-500">{new Date(req.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center">
                    <span className={`font-medium text-xs px-2 py-1 rounded-full ${
                      req.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                      req.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {req.status.toUpperCase()}
                    </span>
                  </div>
                </div>

                {/* Timeline desplegable */}
                {activeReqId === req.id && (
                  <div className="mt-4 pt-4 border-t border-slate-200">
                    <h4 className="text-sm font-semibold text-slate-700 mb-2">Flujo de Aprobación</h4>
                    <p className="text-xs text-slate-500 mb-4">Data: {JSON.stringify(req.data)}</p>
                    <Timeline
                      steps={req.steps}
                      onSignSuccess={refresh}
                    />
                    <Attachments requestId={req.id} requesterId={req.requesterId} />
                  </div>
                )}
              </div>
            ))}
            {requests.length === 0 && <p className="text-sm text-slate-500">No hay solicitudes creadas.</p>}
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

      {/* Modal de Creación */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex justify-between items-center p-6 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">Crear Solicitud</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Tipo</label>
                <select className="w-full p-2 border rounded-lg" value={newReq.type} onChange={e => setNewReq({...newReq, type: e.target.value})}>
                  <option value="expense">Rendición de Gastos</option>
                  <option value="vacation">Vacaciones</option>
                </select>
              </div>
              {newReq.type === 'expense' ? (
                <div>
                  <label htmlFor="new-amount" className="block text-sm font-medium text-slate-700 mb-1">Monto</label>
                  <input id="new-amount" type="number" className="w-full p-2 border rounded-lg" value={newReq.amount} onChange={e => setNewReq({...newReq, amount: parseInt(e.target.value)})} />
                </div>
              ) : (
                <div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="new-start" className="block text-sm font-medium text-slate-700 mb-1">Desde</label>
                      <input id="new-start" type="date" className="w-full p-2 border rounded-lg" value={newReq.startDate} onChange={e => setNewReq({...newReq, startDate: e.target.value})} />
                    </div>
                    <div>
                      <label htmlFor="new-end" className="block text-sm font-medium text-slate-700 mb-1">Hasta</label>
                      <input id="new-end" type="date" className="w-full p-2 border rounded-lg" value={newReq.endDate} min={newReq.startDate} onChange={e => setNewReq({...newReq, endDate: e.target.value})} />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Se cuentan los días de lunes a viernes.</p>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Descripción</label>
                <input type="text" className="w-full p-2 border rounded-lg" value={newReq.description} onChange={e => setNewReq({...newReq, description: e.target.value})} />
              </div>
              {newReq.type === 'expense' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">RUT del proveedor (boleta/factura)</label>
                    <input type="text" className="w-full p-2 border rounded-lg" placeholder="76.123.456-7" value={newReq.providerRut} onChange={e => setNewReq({...newReq, providerRut: e.target.value})} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Nombre del proveedor</label>
                    <input type="text" className="w-full p-2 border rounded-lg" value={newReq.providerName} onChange={e => setNewReq({...newReq, providerName: e.target.value})} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Comprobante (opcional)</label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="w-full text-sm"
                      onChange={e => setReceiptFile(e.target.files?.[0] ?? null)}
                    />
                  </div>
                </>
              )}
              {createError && <p className="text-red-500 text-xs">{createError}</p>}
            </div>
            <div className="p-6 bg-slate-50 flex justify-end gap-3">
              <button onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800">Cancelar</button>
              <button onClick={handleCreate} className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700">Crear Solicitud</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
