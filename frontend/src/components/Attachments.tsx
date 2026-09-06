import { useState, useEffect, useRef } from 'react';
import { Paperclip, Download, Trash2, Upload } from 'lucide-react';
import { apiFetch, apiUpload, downloadFile, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface AttachmentItem {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedById: string;
  createdAt: string;
}

interface AttachmentsProps {
  requestId: string;
  requesterId: string;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function Attachments({ requestId, requesterId }: AttachmentsProps) {
  const { user } = useAuth();
  const [items, setItems] = useState<AttachmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canUpload = user?.id === requesterId;

  const fetchList = async () => {
    try {
      const data = await apiFetch(`/requests/${requestId}/attachments`);
      setItems(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchList();
  }, [requestId]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      setError('');
      setUploading(true);
      await apiUpload(`/requests/${requestId}/attachments`, file);
      fetchList();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo subir el archivo');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setError('');
      await apiFetch(`/attachments/${id}`, { method: 'DELETE' });
      fetchList();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo eliminar el archivo');
    }
  };

  const handleDownload = async (item: AttachmentItem) => {
    try {
      setError('');
      await downloadFile(`/attachments/${item.id}/download`, item.fileName);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo descargar el archivo');
    }
  };

  return (
    <div className="mt-3">
      <h5 className="text-xs font-semibold text-slate-500 uppercase mb-2 flex items-center gap-1.5">
        <Paperclip size={12} /> Comprobantes
      </h5>

      {loading ? (
        <p className="text-xs text-slate-400">Cargando...</p>
      ) : (
        <div className="space-y-1.5">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between bg-white border border-slate-100 rounded-lg px-3 py-1.5 text-sm">
              <button onClick={() => handleDownload(item)} className="flex items-center gap-2 text-slate-700 hover:text-blue-600 truncate text-left">
                <Download size={14} className="shrink-0" />
                <span className="truncate">{item.fileName}</span>
                <span className="text-xs text-slate-400 shrink-0">({formatSize(item.size)})</span>
              </button>
              {item.uploadedById === user?.id && (
                <button onClick={() => handleDelete(item.id)} className="text-slate-300 hover:text-red-500 shrink-0 ml-2">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
          {items.length === 0 && <p className="text-xs text-slate-400">Sin comprobantes adjuntos.</p>}
        </div>
      )}

      {canUpload && (
        <div className="mt-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-medium disabled:opacity-50"
          >
            <Upload size={14} /> {uploading ? 'Subiendo...' : 'Adjuntar boleta o comprobante (JPG, PNG o PDF, máx. 5MB)'}
          </button>
        </div>
      )}
      {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
    </div>
  );
}
