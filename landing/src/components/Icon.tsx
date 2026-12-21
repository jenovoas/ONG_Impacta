import type { ReactNode } from "react";

export type IconName =
  | "arrow-right"
  | "badge-check"
  | "check-circle"
  | "chevron-down"
  | "compass"
  | "dollar-sign"
  | "leaf"
  | "loader"
  | "log-in"
  | "paw-print"
  | "users"
  | "x";

const drawings: Record<IconName, ReactNode> = {
  "arrow-right": <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
  "badge-check": <><path d="M12 3 14.2 4.2l2.5-.2 1.2 2.2 2.2 1.2-.2 2.5L21 12l-1.1 2.1.2 2.5-2.2 1.2-1.2 2.2-2.5-.2L12 21l-2.1-1.1-2.5.2-1.2-2.2L4 16.7l.2-2.5L3 12l1.1-2.1L4 7.4l2.2-1.2 1.2-2.2 2.5.2L12 3Z" /><path d="m9 12 2 2 4-4" /></>,
  "check-circle": <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
  "chevron-down": <path d="m6 9 6 6 6-6" />,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2Z" /></>,
  "dollar-sign": <><path d="M12 2v20" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></>,
  leaf: <><path d="M20.5 3.5C12 3 5.2 6 4 12.2c-.7 3.6 2 6.3 5.6 5.6 6.2-1.2 9.2-8 8.7-14.3Z" /><path d="M4 21c2.7-5.4 6.5-8.4 12-11" /></>,
  loader: <><path d="M12 3v3" /><path d="M12 18v3" /><path d="m4.9 4.9 2.1 2.1" /><path d="m17 17 2.1 2.1" /><path d="M3 12h3" /><path d="M18 12h3" /><path d="m4.9 19.1 2.1-2.1" /><path d="m17 7 2.1-2.1" /></>,
  "log-in": <><path d="M10 17l5-5-5-5" /><path d="M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  "paw-print": <><path d="M12 13c-2.1 0-4.8 3.1-4.8 5.1A2.9 2.9 0 0 0 10.1 21c.8 0 1.3-.4 1.9-.4s1.1.4 1.9.4a2.9 2.9 0 0 0 2.9-2.9C16.8 16.1 14.1 13 12 13Z" /><ellipse cx="5.5" cy="10" rx="2" ry="2.7" /><ellipse cx="18.5" cy="10" rx="2" ry="2.7" /><ellipse cx="9" cy="5.5" rx="2" ry="2.7" /><ellipse cx="15" cy="5.5" rx="2" ry="2.7" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9" /><path d="M16 3.1a4 4 0 0 1 0 7.8" /></>,
  x: <><path d="m18 6-12 12" /><path d="m6 6 12 12" /></>,
};

type IconProps = { name: IconName; className?: string };

export default function Icon({ name, className = "h-5 w-5" }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
      focusable="false"
    >
      {drawings[name]}
    </svg>
  );
}
