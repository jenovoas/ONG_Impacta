"use client";

import { useState } from "react";
import DemoModal from "./DemoModal";

type Props = {
  variant?: "hero" | "cta";
  label?: string;
  icon?: string;
};

export default function DemoButton({ variant = "hero", label, icon }: Props) {
  const [open, setOpen] = useState(false);

  const defaultLabel = "Solicitar demo";
  const defaultIcon = "";
  const displayLabel = label ?? defaultLabel;
  const displayIcon = icon ?? defaultIcon;

  if (variant === "hero") {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#80d8ff] px-7 font-bold text-[#001d32] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:w-auto"
        >
          <span>{displayLabel}</span>
          {displayIcon && <span aria-hidden="true" className="material-symbols-outlined text-xl">{displayIcon}</span>}
        </button>
        {open && <DemoModal open={open} onClose={() => setOpen(false)} />}
      </>
    );
  }

  // CTA bottom variant
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-12 items-center gap-3 rounded-lg bg-[#80d8ff] px-8 font-bold text-[#001d32] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
      >
        <span>{displayLabel}</span>
        {displayIcon && <span aria-hidden="true" className="material-symbols-outlined">{displayIcon}</span>}
      </button>
      {open && <DemoModal open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
