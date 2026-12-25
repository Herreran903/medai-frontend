/** The two lungs and the airway. Same drawing as app/icon.svg. */
export function Lungs({ className, light }: { className?: string; light?: boolean }) {
  const lobe =
    "M27 24.5C27 15 19.5 12.5 14.5 20 7.5 30.5 3.5 43 4.2 53.5 4.5 59 9.5 60.5 13.5 57.5 17 54.8 21 53 24.5 52.2 26.200 51.8 27 50.5 27 48.8Z";
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <path className={light ? "fill-[#d9f1ec]" : "fill-teal"} d={lobe} />
      <path
        className={light ? "fill-[#d9f1ec]" : "fill-teal"}
        d={lobe}
        transform="matrix(-1 0 0 1 64 0)"
      />
      <path
        className="stroke-coral"
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M32 5V24M32 24C32 30 26 31.5 19.5 36M32 24C32 30 38 31.5 44.5 36"
      />
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <Lungs className="size-9" light />
      <span className="text-[26px] leading-none font-[720] tracking-[-0.035em]">MedAI</span>
    </span>
  );
}
