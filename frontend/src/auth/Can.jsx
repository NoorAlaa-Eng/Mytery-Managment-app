import { useAuth } from './AuthContext';

/**
 * Renders its children only when the session holds `permission`.
 *
 * This is a presentation helper, never a security boundary: the API re-checks every
 * request and answers 403 when a role is not allowed.
 */
export default function Can({ permission, emergency = false, fallback = null, children }) {
  const { hasPermission, canUseEmergency } = useAuth();
  const allowed = emergency ? canUseEmergency(permission) : hasPermission(permission);
  return allowed ? children : fallback;
}
