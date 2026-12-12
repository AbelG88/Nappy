import { useEffect, useState } from 'react';
import { getMedia } from '../services/media';

/** URL temporal de un medio guardado en el celular (se libera sola). null mientras carga o si no existe. */
export const useMediaUrl = (id?: string): { url: string | null; missing: boolean } => {
  const [state, setState] = useState<{ url: string | null; missing: boolean }>({ url: null, missing: false });
  useEffect(() => {
    if (!id) {
      setState({ url: null, missing: false });
      return;
    }
    let url: string | null = null;
    let cancelled = false;
    getMedia(id).then(m => {
      if (cancelled) return;
      if (!m) return setState({ url: null, missing: true });
      url = URL.createObjectURL(m.blob);
      setState({ url, missing: false });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return state;
};
