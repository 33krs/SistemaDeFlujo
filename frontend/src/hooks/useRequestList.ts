import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '../lib/api';
import type { RequestItem } from '../lib/requests';

const PAGE_SIZE = 10;

/** A paginated request listing; `reload` goes back to the first page. */
export function useRequestList(path: string) {
  const [items, setItems] = useState<RequestItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const fetchPage = useCallback(
    (skip: number) =>
      apiFetch(`${path}?skip=${skip}&take=${PAGE_SIZE}`)
        .then((page: { items: RequestItem[]; total: number }) => {
          setItems((previous) => (skip === 0 ? page.items : [...previous, ...page.items]));
          setTotal(page.total);
          setError('');
        })
        .catch((e: unknown) => setError(e instanceof ApiError ? e.message : 'Error de conexión'))
        .finally(() => {
          setLoading(false);
          setLoadingMore(false);
        }),
    [path],
  );

  useEffect(() => {
    void fetchPage(0);
  }, [fetchPage]);

  const loadMore = () => {
    setLoadingMore(true);
    void fetchPage(items.length);
  };

  return { items, total, loading, loadingMore, error, loadMore, reload: () => fetchPage(0) };
}
