import { useAuth } from './AuthContext';

/** Returns the permission helpers bound to the current session. */
export function usePermission() {
  const { hasPermission, canUseEmergency, isAdmin } = useAuth();
  return { hasPermission, canUseEmergency, isAdmin };
}

export default usePermission;
