/** Brand glow and fading grid behind a full page (home, join). Its parent needs `relative isolate`. */
export function PageBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_-5%,color-mix(in_oklch,var(--primary)_16%,transparent),transparent)]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--grid-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--grid-line)_1px,transparent_1px)] mask-[radial-gradient(ellipse_75%_60%_at_50%_0%,black,transparent)] bg-size-[56px_56px] opacity-70" />
    </div>
  );
}
