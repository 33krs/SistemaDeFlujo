import { Outlet, Link, useNavigate } from "react-router-dom";
import { LayoutDashboard, FileText, Settings, LogOut, Users as UsersIcon, ClipboardCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { NotificationsBell } from "../NotificationsBell";

const USER_ADMIN_ROLES = ['gerencia', 'rrhh'];

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const canManageUsers = !!user && USER_ADMIN_ROLES.includes(user.role);
  const canApprove = !!user && user.role !== 'colaborador';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = user?.name
    ? user.name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
    : '?';

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shadow-sm">
        <div className="p-6 border-b border-slate-100">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
            Flow
          </h1>
          <p className="text-xs text-slate-500 mt-1">Aprobaciones Inteligentes</p>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          <Link to="/" className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
            <LayoutDashboard size={18} />
            <span className="font-medium text-sm">Dashboard</span>
          </Link>
          <Link to="/requests" className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
            <FileText size={18} />
            <span className="font-medium text-sm">Mis Solicitudes</span>
          </Link>
          {canApprove && (
            <Link to="/approvals" className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
              <ClipboardCheck size={18} />
              <span className="font-medium text-sm">Por aprobar</span>
            </Link>
          )}
          <Link to="/rules" className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
            <Settings size={18} />
            <span className="font-medium text-sm">Reglas</span>
          </Link>
          {canManageUsers && (
            <Link to="/users" className="flex items-center space-x-3 px-3 py-2.5 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors">
              <UsersIcon size={18} />
              <span className="font-medium text-sm">Usuarios</span>
            </Link>
          )}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <button onClick={handleLogout} className="flex items-center space-x-3 px-3 py-2 w-full rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors">
            <LogOut size={18} />
            <span className="font-medium text-sm">Cerrar Sesión</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto bg-slate-50/50 relative">
        {/* Top Header */}
        <header className="h-16 flex items-center justify-end gap-4 px-8 border-b border-slate-200/50 bg-white/50 backdrop-blur-md sticky top-0 z-10">
          <NotificationsBell />
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-500 text-white flex items-center justify-center font-bold text-sm shadow-md">
              {initials}
            </div>
            <div className="text-sm">
              <p className="font-semibold text-slate-700">{user?.name}</p>
              <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="p-8 max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-500">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
