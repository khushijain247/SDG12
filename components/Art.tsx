// Hand-drawn style grocery illustrations (flat, earthy palette)
type P = { className?: string };

export const Carrot = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M34 14c2-6 8-9 12-8-1 5-5 9-10 10M30 14c-3-6-1-11 2-13 3 4 3 9 0 13M36 16c5-2 11 0 13 3-4 3-9 3-13 0" fill="#7C8C5B" />
    <path d="M38 18c4 4 3 9-1 13L14 56c-3 3-7-1-5-4l20-33c3-4 6-4 9-1z" fill="#C8743F" />
    <path d="M22 38l5 2M18 45l4 2M28 30l4 2" stroke="#9A5228" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const Tomato = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <circle cx="32" cy="36" r="20" fill="#B85C38" />
    <ellipse cx="24" cy="30" rx="5" ry="3" fill="#D88A63" opacity=".7" />
    <path d="M32 18l-8-3 5 6-9 1 9 3M32 18l8-3-5 6 9 1-9 3M32 18v-7" stroke="#5F6F3A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

export const Leaf = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M10 54C10 26 28 10 56 8c0 28-16 46-46 46z" fill="#7C8C5B" />
    <path d="M12 52C24 40 36 28 50 14" stroke="#5F6F3A" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const Bread = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M8 34c0-11 11-18 24-18s24 7 24 18c0 3-2 5-5 5v12H13V39c-3 0-5-2-5-5z" fill="#D9A441" />
    <path d="M13 39h38" stroke="#B07F2A" strokeWidth="2" />
    <path d="M22 24l4 8M31 22l3 9M40 24l2 8" stroke="#B07F2A" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

export const Milk = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M22 6h20v8l6 10v34H16V24l6-10z" fill="#F6F0E4" stroke="#6B4F3A" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M16 34h32v14H16z" fill="#A3B18A" />
    <path d="M22 14h20" stroke="#6B4F3A" strokeWidth="2.5" />
  </svg>
);

export const Eggplant = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M36 18c10 2 16 12 12 24-4 13-18 18-28 12-8-5-6-15 2-21 5-4 6-14 14-15z" fill="#6B4A5E" />
    <path d="M34 16c-2-5 0-9 4-10M30 20c3-4 9-5 12-2-2 4-7 5-12 2z" stroke="#5F6F3A" strokeWidth="3" strokeLinecap="round" fill="#7C8C5B" />
  </svg>
);

export const Jar = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <rect x="18" y="8" width="28" height="8" rx="2" fill="#6B4F3A" />
    <path d="M16 18h32v34a6 6 0 01-6 6H22a6 6 0 01-6-6z" fill="#EADFCB" stroke="#6B4F3A" strokeWidth="2.5" />
    <path d="M16 30h32v14H16z" fill="#D9A441" />
  </svg>
);

export const Bottle = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M27 6h10v10l5 8v32a3 3 0 01-3 3H25a3 3 0 01-3-3V24l5-8z" fill="#A3B18A" stroke="#5F6F3A" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M22 34h20v12H22z" fill="#F6F0E4" />
  </svg>
);

export const Chips = ({ className }: P) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden>
    <path d="M16 8l32 0-2 6 3 36-3 6H18l-3-6 3-36z" fill="#B85C38" />
    <path d="M18 14h28M18 50h28" stroke="#8E4527" strokeWidth="2" />
    <circle cx="32" cy="32" r="8" fill="#D9A441" />
  </svg>
);

export const Basket = ({ className }: P) => (
  <svg viewBox="0 0 220 170" className={className} aria-hidden>
    <svg x="40" y="0" width="80" height="80"><Carrot /></svg>
    <svg x="96" y="10" width="70" height="70"><Tomato /></svg>
    <svg x="134" y="0" width="66" height="66"><Leaf /></svg>
    <svg x="20" y="26" width="64" height="64"><Bread /></svg>
    <svg x="120" y="34" width="56" height="56"><Eggplant /></svg>
    <path d="M14 82h192l-18 74a10 10 0 01-10 8H42a10 10 0 01-10-8z" fill="#8A6A4D" />
    <path d="M14 82h192" stroke="#6B4F3A" strokeWidth="8" strokeLinecap="round" />
    <path d="M40 100h140M46 122h128M52 144h116" stroke="#6B4F3A" strokeWidth="3" opacity=".55" />
    <path d="M70 92v62M110 92v64M150 92v62" stroke="#6B4F3A" strokeWidth="3" opacity=".35" />
  </svg>
);

export function CategoryIcon({ category, className = 'w-9 h-9' }: { category: string; className?: string }) {
  const map: Record<string, (p: P) => JSX.Element> = {
    Dairy: Milk, Bakery: Bread, 'Fresh produce': Carrot, 'Packaged snacks': Chips,
    Beverages: Bottle, 'Dry staples': Jar, 'Canned goods': Jar,
  };
  const C = map[category] ?? Leaf;
  return <C className={className} />;
}
