import { forwardRef, useCallback } from 'react';
import { Link, useNavigate, type LinkProps, type NavigateOptions, type To } from 'react-router-dom';
import { withViewTransition } from '../lib/motion';

/** navigate() wrapped in a view transition (cross-fade with an 8px rise). */
export function useVTNavigate() {
  const navigate = useNavigate();
  return useCallback(
    (to: To | number, opts?: NavigateOptions) =>
      withViewTransition(() => (typeof to === 'number' ? navigate(to) : navigate(to, opts))),
    [navigate],
  );
}

/** A Link that changes screens through the View Transitions API where supported. */
export const VTLink = forwardRef<HTMLAnchorElement, LinkProps>(function VTLink({ onClick, to, replace, state, ...rest }, ref) {
  const go = useVTNavigate();
  return (
    <Link
      ref={ref}
      to={to}
      replace={replace}
      state={state}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        go(to, { replace, state });
      }}
      {...rest}
    />
  );
});
