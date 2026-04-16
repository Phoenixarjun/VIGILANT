export function Footer() {
  return (
    <footer className="w-full text-center text-sm text-[var(--text-tertiary)] flex flex-wrap justify-center gap-x-4 gap-y-2 pt-8 pb-4">
      <span>&copy; {new Date().getFullYear()} VIGILANT. All rights reserved.</span>
      <a href="#" className="hover:text-[var(--text-primary)] transition-colors">Terms</a>
      <a href="#" className="hover:text-[var(--text-primary)] transition-colors">Privacy</a>
    </footer>
  );
}
