import type { ReactNode } from 'react';
import { formatDate, formatMoney, type RequestData } from '../lib/requests';

interface RequestDetailProps {
  type: string;
  data: RequestData;
}

export function RequestDetail({ type, data }: RequestDetailProps) {
  const rows: [string, ReactNode][] = [];

  if (type === 'expense') {
    if (data.amount !== undefined) rows.push(['Monto', formatMoney(data.amount)]);
    const provider = [data.providerName, data.providerRut && `(${data.providerRut})`].filter(Boolean).join(' ');
    if (provider) rows.push(['Proveedor', provider]);
  } else {
    if (data.startDate && data.endDate) {
      rows.push(['Fechas', `${formatDate(data.startDate)} al ${formatDate(data.endDate)}`]);
    }
    if (data.days !== undefined) rows.push(['Duración', `${data.days} ${data.days === 1 ? 'día hábil' : 'días hábiles'}`]);
  }
  if (data.description) rows.push(['Descripción', data.description]);

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm mb-4">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-slate-500">{label}</dt>
          <dd className="text-slate-800">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
