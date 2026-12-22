import React from 'react';
import { Link, useNavigate, type LinkProps } from 'react-router-dom';
import { runViewTransition, type NavDirection } from '../lib/view-transition';

type TransitionLinkProps = LinkProps & {
  direction?: NavDirection;
};

export const TransitionLink: React.FC<TransitionLinkProps> = ({
  direction = 'forward',
  onClick,
  target,
  ...props
}) => {
  const navigate = useNavigate();

  return (
    <Link
      {...props}
      target={target}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (target && target !== '_self') return;
        if (!supportsNativeTransition()) {
          return;
        }
        event.preventDefault();
        runViewTransition(() => navigate(props.to), direction);
      }}
    />
  );
};

function supportsNativeTransition(): boolean {
  if (typeof document === 'undefined') return false;
  return typeof (document as Document & { startViewTransition?: unknown }).startViewTransition === 'function';
}
