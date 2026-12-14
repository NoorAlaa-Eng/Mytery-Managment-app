import { useCallback } from 'react';
import { useApiResource } from './useApiResource';

export function useListResource(listFn, params) {
  const key = JSON.stringify(params);
  const loader = useCallback(() => listFn(JSON.parse(key)), [key, listFn]);
  return useApiResource(loader);
}
