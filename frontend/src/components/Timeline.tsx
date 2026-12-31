import { CheckCircle, Clock, AlertTriangle, XCircle, MinusCircle } from 'lucide-react';
import { useState } from 'react';
import { SignatureModal } from './SignatureModal';
import { apiFetch, ApiError } from '../lib/api';

interface Step {
  id: string;
  approverRole: string;
  status: string;
  signedAt: string | null;
  comments?: string | null;
}

interface TimelineProps {
  steps: Step[];
  onSignSuccess: () => void;
}

export function Timeline({ steps, onSignSuccess }: TimelineProps) {
  const [activeStep, setActiveStep] = useState<Step | null>(null);
  const [mode, setMode] = useState<'approve' | 'reject'>('approve');
  const [error, setError] = useState('');

  const openModal = (step: Step, actionMode: 'approve' | 'reject') => {
    setError('');
    setMode(actionMode);
    setActiveStep(step);
  };

  const handleConfirm = async (pin: string, reason?: string) => {
    if (!activeStep) return;
    try {
      const path = mode === 'reject' ? '/signatures/reject' : '/signatures/sign';
      const body = mode === 'reject' ? { stepId: activeStep.id, pin, reason } : { stepId: activeStep.id, pin };
      await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
      setError('');
      onSignSuccess();
      setActiveStep(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error de conexión');
    }
  };

  return (
    <div className="space-y-2 mt-4">
      {steps.map((step, idx) => (
        <div key={step.id} className="flex items-start space-x-4">
          <div className="flex flex-col items-center">
            {step.status === 'approved' ? (
              <CheckCircle className="text-emerald-500 w-6 h-6" />
            ) : step.status === 'rejected' ? (
              <XCircle className="text-red-500 w-6 h-6" />
            ) : step.status === 'skipped' ? (
              <MinusCircle className="text-slate-300 w-6 h-6" />
            ) : step.status === 'pending' ? (
              <Clock className="text-amber-500 w-6 h-6 animate-pulse" />
            ) : step.status === 'escalated' ? (
              <AlertTriangle className="text-red-500 w-6 h-6" />
            ) : (
              <div className="w-6 h-6 rounded-full border-2 border-slate-300 bg-white"></div>
            )}
            {idx !== steps.length - 1 && <div className="w-0.5 h-10 bg-slate-200 my-1"></div>}
          </div>
          <div className="pt-0.5">
            <h4 className="font-medium text-slate-800 capitalize">{step.approverRole}</h4>
            <p className="text-sm text-slate-500">
              {step.status === 'approved'
                ? `Aprobado el ${new Date(step.signedAt || '').toLocaleDateString()}`
                : step.status === 'rejected'
                  ? `Rechazado${step.comments ? `: ${step.comments}` : ''}`
                  : step.status === 'skipped'
                    ? 'No aplica (solicitud rechazada antes de este paso)'
                    : step.status === 'pending'
                      ? 'Esperando aprobación'
                      : step.status === 'escalated'
                        ? 'Escalado por inactividad'
                        : 'En espera'}
            </p>
            {(step.status === 'pending' || step.status === 'escalated') && (
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => openModal(step, 'approve')}
                  className="text-sm bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 shadow-sm transition-colors"
                >
                  Firmar
                </button>
                <button
                  onClick={() => openModal(step, 'reject')}
                  className="text-sm bg-white border border-red-200 text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50 shadow-sm transition-colors"
                >
                  Rechazar
                </button>
              </div>
            )}
          </div>
        </div>
      ))}

      {activeStep && (
        <SignatureModal
          isOpen={true}
          mode={mode}
          stepName={activeStep.approverRole}
          error={error}
          onClose={() => setActiveStep(null)}
          onConfirm={handleConfirm}
        />
      )}
    </div>
  );
}
