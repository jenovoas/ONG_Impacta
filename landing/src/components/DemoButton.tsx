"use client";

import { useState } from "react";
import DemoModal from "./DemoModal";

type Props = {
  variant?: "hero" | "cta";
  label?: string;
};

export default function DemoButton({ variant = "hero", label }: Props) {
  const [open, setOpen] = useState(false);

  const defaultLabel = variant === "hero" ? "Solicitar Demostración" : "Solicitar una Demo";
  const displayLabel = label ?? defaultLabel;

  if (variant === "hero") {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-12 w-full rounded-xl bg-gradient-to-r from-[#00a8ff] to-[#00d4aa] px-6 py-3 text-base font-bold text-[#003352] shadow-xl shadow-[#00a8ff]/25 transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
        >
          <span>{displayLabel}</span>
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
        className="inline-flex min-h-12 items-center rounded-xl bg-gradient-to-r from-[#00a8ff] to-[#00d4aa] px-6 py-3 text-base font-bold text-[#003352] shadow-lg shadow-[#00a8ff]/20 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <span>{displayLabel}</span>
      </button>
      {open && <DemoModal open={open} onClose={() => setOpen(false)} />}
    </>
  );
}
