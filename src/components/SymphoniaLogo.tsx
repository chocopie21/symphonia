export function SymphoniaLogo() {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.25"
          y="1.25"
          width="25.5"
          height="25.5"
          rx="6"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <rect x="6.5" y="7" width="15" height="2.2" rx="1.1" fill="currentColor" />
        <rect x="6.5" y="12.9" width="10.5" height="2.2" rx="1.1" fill="currentColor" />
        <rect x="19" y="12.9" width="2.5" height="2.2" rx="1.1" fill="currentColor" />
        <rect x="6.5" y="18.8" width="15" height="2.2" rx="1.1" fill="currentColor" />
      </svg>
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
        Symphonia
      </span>
    </div>
  );
}
