import { useEffect } from 'react';
import { useAuth } from '@clerk/react';
import { setAuthTokenGetter } from '../../api';

export default function ClerkApiBridge({ children }) {
  const { getToken } = useAuth();

  useEffect(() => {
    setAuthTokenGetter(getToken);

    return () => {
      setAuthTokenGetter(null);
    };
  }, [getToken]);

  return children;
}
