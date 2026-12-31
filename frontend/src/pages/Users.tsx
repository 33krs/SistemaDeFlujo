import { useState, useEffect } from 'react';
import { Plus, KeyRound, UserPlus } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { isDemoMode } from '../lib/demo';

const ROLES = ['colaborador', 'jefatura', 'gerencia', 'finanzas', 'rrhh'];

interface UserRow {
  id: string;
  email: string;
  name: string;
  rut: string | null;
  department: string;
  role: string;
}

export function Users() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resetPinFor, setResetPinFor] = useState<UserRow | null>(null);
  const [newPin, setNewPin] = useState('');

  const [newUser, setNewUser] = useState({
    email: '',
    name: '',
    rut: '',
    department: '',
    role: 'colaborador',
    pin: '',
  });

  const fetchUsers = async () => {
    try {
      const data = await apiFetch('/users');
      setUsers(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error de conexión');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreate = async () => {
    try {
      setError('');
      await apiFetch('/users', { method: 'POST', body: JSON.stringify(newUser) });
      setNewUser({ email: '', name: '', rut: '', department: '', role: 'colaborador', pin: '' });
      fetchUsers();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error de conexión');
    }
  };

  const handleRoleOrDeptChange = async (user: UserRow, field: 'role' | 'department', value: string) => {
    try {
      setError('');
      await apiFetch(`/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ [field]: value }) });
      fetchUsers();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error de conexión');
    }
  };

  const handleResetPin = async () => {
    if (!resetPinFor || newPin.length !== 6) return;
    try {
      setError('');
      await apiFetch(`/users/${resetPinFor.id}/reset-pin`, { method: 'PATCH', body: JSON.stringify({ pin: newPin }) });
      setResetPinFor(null);
      setNewPin('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error de conexión');
    }
  };

  return (
    <div className="space-y-6">
      {isDemoMode() && (
        <p className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl p-4">
          En la demo puedes ver los usuarios, pero no crearlos ni modificarlos.
        </p>
      )}
      <div>
        <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Gestión de Usuarios</h2>
        <p className="text-slate-500 text-sm mt-1">Crea empleados, ajusta su rol/departamento y resetea su PIN.</p>
      </div>

      {error && <p className="text-red-500 text-sm">{error}</p>}

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <h3 className="font-semibold text-slate-800 text-lg mb-4 flex items-center gap-2">
          <UserPlus size={18} /> Nuevo Usuario
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <input className="p-2 border rounded-lg" placeholder="Correo" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
          <input className="p-2 border rounded-lg" placeholder="Nombre" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} />
          <input className="p-2 border rounded-lg" placeholder="RUT (opcional)" value={newUser.rut} onChange={(e) => setNewUser({ ...newUser, rut: e.target.value })} />
          <input className="p-2 border rounded-lg" placeholder="Departamento" value={newUser.department} onChange={(e) => setNewUser({ ...newUser, department: e.target.value })} />
          <select className="p-2 border rounded-lg" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            className="p-2 border rounded-lg font-mono"
            placeholder="PIN inicial (6 dígitos)"
            maxLength={6}
            value={newUser.pin}
            onChange={(e) => setNewUser({ ...newUser, pin: e.target.value.replace(/\D/g, '') })}
          />
        </div>
        <button
          onClick={handleCreate}
          disabled={!newUser.email || !newUser.name || !newUser.department || newUser.pin.length !== 6}
          className="mt-4 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-4 py-2 rounded-lg font-medium shadow-sm flex items-center gap-2"
        >
          <Plus size={16} /> Crear Usuario
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
        <h3 className="font-semibold text-slate-800 text-lg mb-4">Usuarios</h3>
        {loading ? (
          <p>Cargando...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="py-2 pr-4">Nombre</th>
                  <th className="py-2 pr-4">Correo</th>
                  <th className="py-2 pr-4">Departamento</th>
                  <th className="py-2 pr-4">Rol</th>
                  <th className="py-2 pr-4">PIN</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-slate-50">
                    <td className="py-2 pr-4 font-medium text-slate-800">{u.name}</td>
                    <td className="py-2 pr-4 text-slate-500">{u.email}</td>
                    <td className="py-2 pr-4">
                      <input
                        defaultValue={u.department}
                        onBlur={(e) => e.target.value !== u.department && handleRoleOrDeptChange(u, 'department', e.target.value)}
                        className="p-1.5 border rounded-lg w-32"
                      />
                    </td>
                    <td className="py-2 pr-4">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleOrDeptChange(u, 'role', e.target.value)}
                        className="p-1.5 border rounded-lg"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-4">
                      <button
                        onClick={() => setResetPinFor(u)}
                        className="flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600"
                      >
                        <KeyRound size={14} /> Resetear
                      </button>
                    </td>
                  </tr>
                ))}
                {users.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-slate-500">No hay usuarios.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {resetPinFor && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-1">Resetear PIN</h3>
            <p className="text-sm text-slate-500 mb-4">Nuevo PIN para {resetPinFor.name}</p>
            <input
              type="text"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              className="w-full p-3 border rounded-xl text-center text-2xl tracking-[0.4em] font-mono mb-4"
              placeholder="••••••"
              autoFocus
            />
            <div className="flex gap-3">
              <button onClick={() => { setResetPinFor(null); setNewPin(''); }} className="flex-1 px-4 py-2 border rounded-xl text-slate-600">
                Cancelar
              </button>
              <button
                onClick={handleResetPin}
                disabled={newPin.length !== 6}
                className="flex-1 px-4 py-2 bg-blue-600 disabled:bg-blue-300 text-white rounded-xl"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
