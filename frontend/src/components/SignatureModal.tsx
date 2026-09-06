import React, { useState } from 'react';
import { KeyRound, ShieldCheck, ShieldX, X } from 'lucide-react';

interface SignatureModalProps {
  isOpen: boolean;
  mode?: 'approve' | 'reject';
  onClose: () => void;
  onConfirm: (pin: string, reason?: string) => void;
  stepName: string;
  error?: string;
}

export function SignatureModal({ isOpen, mode = 'approve', onClose, onConfirm, stepName, error: serverError }: SignatureModalProps) {
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const displayError = error || serverError;
  const isReject = mode === 'reject';

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length !== 6 || !/^\d+$/.test(pin)) {
      setError('El PIN debe contener exactamente 6 dígitos numéricos.');
      return;
    }
    if (isReject && reason.trim().length < 5) {
      setError('Indica un motivo de rechazo de al menos 5 caracteres.');
      return;
    }
    setError('');
    onConfirm(pin, isReject ? reason.trim() : undefined);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-xl overflow-hidden animate-in slide-in-from-bottom-4">
        {/* Header */}
        <div className={`p-6 flex justify-between items-start text-white bg-gradient-to-r ${isReject ? 'from-red-600 to-rose-600' : 'from-blue-600 to-indigo-600'}`}>
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-white/20 rounded-lg backdrop-blur-md">
              {isReject ? <ShieldX className="w-6 h-6 text-white" /> : <ShieldCheck className="w-6 h-6 text-white" />}
            </div>
            <div>
              <h3 className="font-bold text-lg">{isReject ? 'Rechazar Solicitud' : 'Firma Digital'}</h3>
              <p className="text-white/80 text-sm">Autorización requerida</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/70 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-6">
          <div className="text-center mb-6">
            <p className="text-slate-600 text-sm">
              Estás a punto de {isReject ? 'rechazar' : 'firmar la aprobación'} como <span className="font-semibold text-slate-800">{stepName}</span>.
              Esta acción tiene validez legal y quedará registrada.
            </p>
          </div>

          {isReject && (
            <div className="mb-6">
              <label className="block text-sm font-medium text-slate-700 mb-2">Motivo del rechazo</label>
              <textarea
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError('');
                }}
                rows={3}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none resize-none"
                placeholder="Ej. Falta boleta de respaldo, monto excede el presupuesto..."
              />
            </div>
          )}

          <div className="mb-6">
            <label className="block text-sm font-medium text-slate-700 mb-2 text-center">
              Ingresa tu PIN de 6 dígitos
            </label>
            <div className="relative max-w-[200px] mx-auto">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <KeyRound className="w-5 h-5 text-slate-400" />
              </div>
              <input
                type="password"
                maxLength={6}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, ''));
                  setError('');
                }}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-center text-2xl tracking-[0.5em] font-mono focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow outline-none"
                placeholder="••••••"
                autoFocus
              />
            </div>
            {displayError && (
              <p className="text-red-500 text-xs text-center mt-2">{displayError}</p>
            )}
          </div>

          {/* Footer */}
          <div className="flex space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 border border-slate-200 text-slate-700 font-medium rounded-xl hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pin.length !== 6 || (isReject && reason.trim().length < 5)}
              className={`flex-1 px-4 py-2.5 text-white font-medium rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm ${
                isReject ? 'bg-red-600 hover:bg-red-700 shadow-red-200' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-200'
              }`}
            >
              {isReject ? 'Rechazar Solicitud' : 'Firmar y Aprobar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
