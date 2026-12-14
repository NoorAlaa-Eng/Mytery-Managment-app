import { useCallback, useEffect, useState } from 'react';

export function useApiResource(loader, { immediate = true } = {}) {
  const [state, setState] = useState({
    status: immediate ? 'loading' : 'idle',
    data: null,
    error: null,
  });

  const reload = useCallback(async () => {
    setState((previous) => ({ ...previous, status: 'loading', error: null }));
    try {
      const data = await loader();
      setState({ status: 'success', data, error: null });
    } catch (error) {
      setState({ status: 'error', data: null, error });
    }
  }, [loader]);

  useEffect(() => {
    if (!immediate) return undefined;

    let active = true;
    (async () => {
      try {
        const data = await loader();
        if (active) setState({ status: 'success', data, error: null });
      } catch (error) {
        if (active) setState({ status: 'error', data: null, error });
      }
    })();

    return () => {
      active = false;
    };
  }, [immediate, loader]);

  return { ...state, reload };
}
