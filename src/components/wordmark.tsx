export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`text-[1.4rem] font-extrabold tracking-[-0.03em] text-primary ${className}`}>
      True<span className="text-primary-strong">Total</span>
    </span>
  );
}
