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
          <linearGradient id="tsNavBrand" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0f766e" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
          <linearGradient id="tsNavGold" x1="16" y1="14" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#tsNavBrand)" />
        <path
          d="M16 46V29C16 20.163 23.163 13 32 13C40.837 13 48 20.163 48 29V46"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle cx="32" cy="27" r="6.5" fill="url(#tsNavGold)" />
        <path d="M14 46H50" stroke="#5eead4" strokeWidth="2.6" strokeLinecap="round" />
        <path
          d="M22 39C25 36 28.5 34.5 32 34.5C35.5 34.5 39 36 42 39"
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeOpacity="0.85"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span className="text-xl font-extrabold tracking-tight text-slate-900">
          Trip<span className="text-teal-700">Sphere</span>
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          Hotels &amp; Resorts
        </span>
      </div>
    </div>
  );
}
