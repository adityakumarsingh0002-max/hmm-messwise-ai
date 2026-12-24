import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/client';

export default function useApi(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const latest = useRef(0);
  const reload = useCallback(() => {
    const call = ++latest.current;
    return apiRequest(path)
      .then((data) => call === latest.current && setState({ data, error: '', loading: false }))
      .catch((e) => call === latest.current && setState((s) => ({ ...s, error: e.message, loading: false })));
  }, [path]);
  useEffect(() => {
    setState((s) => ({ ...s, loading: true }));
    reload();
    return () => { latest.current++; };
  }, [reload]);
  return { ...state, reload };
}
