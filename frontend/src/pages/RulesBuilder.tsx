import { useState, useEffect } from "react";
import { Plus, FileText, Pencil, X, Power } from "lucide-react";
import { apiFetch, ApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const ALLOWED_ROLES = ['gerencia', 'rrhh'];

const EMPTY_FORM = {
  name: "",
  type: "expense",
  priority: 1,
  field: "amount",
  operator: ">",
  value: 0,
  addStep: "gerencia"
};

export function RulesBuilder() {
  const { user } = useAuth();
  const canManageRules = !!user && ALLOWED_ROLES.includes(user.role);

  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const fetchRules = async () => {
    try {
      const data = await apiFetch("/rules");
      setRules(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  const startEdit = (r: any) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      type: r.type,
      priority: r.priority,
      field: r.condition.field,
      operator: r.condition.operator,
      value: r.condition.value,
      addStep: r.actions.addStep,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError('');
  };

  const handleSave = async () => {
    const payload = {
      name: form.name,
      type: form.type,
      priority: Number(form.priority),
      condition: { field: form.field, operator: form.operator, value: Number(form.value) },
      actions: { addStep: form.addStep },
      ...(editingId === null ? { isActive: true } : {}),
    };

    try {
      setError('');
      if (editingId === null) {
        await apiFetch("/rules", { method: "POST", body: JSON.stringify(payload) });
      } else {
        await apiFetch(`/rules/${editingId}`, { method: "PUT", body: JSON.stringify(payload) });
      }
      cancelEdit();
      fetchRules();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error de conexión');
    }
  };

  const toggleActive = async (r: any) => {
    try {
      setError('');
      await apiFetch(`/rules/${r.id}`, { method: "PUT", body: JSON.stringify({ isActive: !r.isActive }) });
      fetchRules();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error de conexión');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Constructor de Reglas (Rule Builder)</h2>
        <p className="text-slate-500 text-sm mt-1">Configura las condiciones para alterar dinámicamente el flujo de aprobación.</p>
      </div>

      {!canManageRules && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl p-4">
          Tu rol ({user?.role}) puede ver las reglas pero no crearlas ni editarlas. Solo Gerencia y RRHH pueden hacerlo.
        </div>
      )}

      {canManageRules && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-800 text-lg">{editingId === null ? 'Nueva Regla' : 'Editar Regla'}</h3>
            {editingId !== null && (
              <button onClick={cancelEdit} className="text-slate-400 hover:text-slate-600 flex items-center gap-1 text-sm">
                <X size={16} /> Cancelar edición
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Nombre</label>
              <input type="text" className="w-full p-2 border rounded-lg" placeholder="Ej. Aprobación Gerencia" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Tipo Solicitud</label>
              <select className="w-full p-2 border rounded-lg" value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                <option value="expense">Rendición (Gasto)</option>
                <option value="vacation">Vacaciones</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Campo</label>
              <select className="w-full p-2 border rounded-lg" value={form.field} onChange={e => setForm({...form, field: e.target.value})}>
                <option value="amount">Monto</option>
                <option value="days">Días</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Operador</label>
              <select className="w-full p-2 border rounded-lg" value={form.operator} onChange={e => setForm({...form, operator: e.target.value})}>
                <option value=">">Mayor a</option>
                <option value="<">Menor a</option>
                <option value="==">Igual a</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Valor</label>
              <input type="number" className="w-full p-2 border rounded-lg" value={form.value} onChange={e => setForm({...form, value: parseInt(e.target.value)})} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Acción (Agregar Paso)</label>
              <select className="w-full p-2 border rounded-lg" value={form.addStep} onChange={e => setForm({...form, addStep: e.target.value})}>
                <option value="gerencia">Gerencia</option>
                <option value="finanzas">Finanzas</option>
                <option value="rrhh">RRHH</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Prioridad (Orden)</label>
              <input type="number" className="w-full p-2 border rounded-lg" value={form.priority} onChange={e => setForm({...form, priority: parseInt(e.target.value)})} />
            </div>
            <div className="flex items-end">
              <button onClick={handleSave} disabled={!form.name} className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white p-2 rounded-lg font-medium shadow-sm flex items-center justify-center gap-2">
                <Plus size={16} /> {editingId === null ? 'Crear Regla' : 'Guardar Cambios'}
              </button>
            </div>
          </div>
          {error && <p className="text-red-500 text-xs">{error}</p>}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <h3 className="font-semibold text-slate-800 text-lg mb-4">Reglas</h3>
        {loading ? <p>Cargando...</p> : (
          <div className="space-y-3">
            {rules.map((r: any) => (
              <div key={r.id} className={`flex items-center justify-between p-4 border rounded-xl ${r.isActive ? 'border-slate-100 bg-slate-50' : 'border-slate-100 bg-slate-50/50 opacity-60'}`}>
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-blue-100 text-blue-600 rounded-lg"><FileText size={20} /></div>
                  <div>
                    <h4 className="font-semibold text-slate-800 flex items-center gap-2">
                      {r.name}
                      {!r.isActive && <span className="text-[10px] uppercase font-bold text-slate-500 bg-slate-200 px-1.5 py-0.5 rounded">Inactiva</span>}
                    </h4>
                    <p className="text-xs text-slate-500">
                      <span className="uppercase font-semibold text-slate-600">{r.type}</span> — Si <span className="font-mono text-slate-700 bg-slate-200 px-1 rounded">{r.condition.field} {r.condition.operator} {r.condition.value}</span> entonces agregar paso: <span className="font-semibold capitalize">{r.actions.addStep}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-xs font-medium text-slate-500 bg-white px-3 py-1 rounded-full border">
                    Prioridad: {r.priority}
                  </div>
                  {canManageRules && (
                    <>
                      <button onClick={() => startEdit(r)} title="Editar" className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-white">
                        <Pencil size={16} />
                      </button>
                      <button onClick={() => toggleActive(r)} title={r.isActive ? 'Desactivar' : 'Activar'} className={`p-1.5 rounded-lg hover:bg-white ${r.isActive ? 'text-slate-400 hover:text-red-600' : 'text-slate-400 hover:text-emerald-600'}`}>
                        <Power size={16} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {rules.length === 0 && <p className="text-slate-500 text-sm text-center py-4">No hay reglas configuradas.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
