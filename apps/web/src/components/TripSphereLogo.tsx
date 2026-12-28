export function TripSphereLogo({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="tsNavGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#4f46e5" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#tsNavGrad)" />
        <circle cx="32" cy="28" r="14" stroke="#ffffff" strokeWidth="3.2" />
        <ellipse cx="32" cy="28" rx="6.5" ry="14" stroke="#ffffff" strokeWidth="2.2" strokeOpacity="0.9" />
        <path d="M18 28h28" stroke="#ffffff" strokeWidth="2.2" strokeOpacity="0.9" />
        <path d="M32 48l-6-8h12l-6 8z" fill="#38bdf8" />
      </svg>
      <div className="flex flex-col leading-none">
        <span className="text-xl font-extrabold tracking-tight text-slate-900">
          Trip<span className="text-sky-600">Sphere</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          Stays &amp; Reservations
        </span>
      </div>
    </div>
  );
}
