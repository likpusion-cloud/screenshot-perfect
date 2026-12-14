export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" className="fill-primary" />
      <path
        d="M19 15h13c9.4 0 17 7.6 17 17s-7.6 17-17 17h-5l-8 6.5V15z"
        className="fill-primary-foreground"
      />
      <circle cx="32" cy="32" r="5.5" className="fill-primary" />
    </svg>
  );
}
