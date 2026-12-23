export default function Logo({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#dfe3ea" /><circle cx="20" cy="20" r="19" fill="none" stroke="#aab1be" />
      <circle cx="20" cy="20" r="16" fill="#f6f7f9" />
      <circle cx="20" cy="26" r="7.5" fill="#ffc72e" /><circle cx="11.6" cy="17" r="4.4" fill="#1c8049" /><circle cx="20" cy="11.6" r="4.4" fill="#cf2f2a" /><circle cx="28.4" cy="17" r="4.4" fill="#6d3580" />
    </svg>
  );
}
