'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ICONS: Record<string, string> = {
  home: 'M3 9l7-6 7 6v8H3z',
  clients: 'M7 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 17c0-3 2.2-5 5-5s5 2 5 5M13 4.5a3 3 0 0 1 0 5.5M15 12c1.8.6 3 2.4 3 5',
  orders: 'M4 3h12v14H4zM7 7h6M7 10h6M7 13h4',
  inventory: 'M3 6l7-3 7 3v8l-7 3-7-3zM3 6l7 3 7-3M10 9v8',
  inbounds: 'M2 6h10v8H2zM12 9h4l2 3v2h-6',
  tracking: 'M10 18s6-5.3 6-9.5a6 6 0 0 0-12 0C4 12.7 10 18 10 18zM10 10.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  invoices: 'M5 2h10v16l-2-1.5L11 18l-2-1.5L7 18l-2-1.5zM8 7h4M8 10h4',
  support: 'M3 4h14v10H8l-4 3v-3H3z',
  team: 'M10 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 17c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5',
  activity: 'M2 10h3l2-5 3 10 2-5h6',
  bell: 'M5 8a5 5 0 0 1 10 0c0 4 1.5 5.5 1.5 5.5h-13S5 12 5 8z M8.3 16.3a1.8 1.8 0 0 0 3.4 0',
  warehouses: 'M2 8l8-5 8 5v10H2zM6 18v-6h8v6M6 15h8',
  transfers: 'M3 7h12l-3-3M17 13H5l3 3',
  shipping: 'M2 6h10v8H2zM12 9h3.5L18 11.5V14h-6M5 16.5a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zM14.5 16.5a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8z',
  stores: 'M3 7l1.5-4h11L17 7M3 7v10h14V7M3 7c0 1.4 1.1 2.5 2.5 2.5S8 8.4 8 7c0 1.4 1 2.5 2 2.5s2-1.1 2-2.5c0 1.4 1.1 2.5 2.5 2.5S17 8.4 17 7M8 17v-4h4v4',
  reports: 'M4 16.5V9M8.5 16.5V4M13 16.5v-6M17 16.5V7',
  production: 'M2 17.5h16M3 17.5V9l4.5 3V9l4.5 3V5.5h4.5v12M14 9h1M14 12h1M14 15h1M5.5 15h1M9.5 15h1',
  b2b: 'M2 13.5h11l2.5-3.5H18M2 13.5l1.5 3h11l1.5-3M5 13.5V8h6v5.5M8 8V5h3M13.5 10V7h2',
  finance: 'M3 16.5h14M5 13.5V9.5M8.5 13.5V6.5M12 13.5V8M15.5 13.5V4.5',
  rates: 'M5 2.5h10v15H5zM7.5 5h5v3h-5zM7.5 11h.01M10 11h.01M12.5 11h.01M7.5 14h.01M10 14h.01M12.5 14h.01',
  pricing: 'M10.5 2.5H17v6.5l-8 8-6.5-6.5zM13.5 6.5h.01',
  company: 'M3 17.5h14M4.5 17.5V5l6-2.5v15M10.5 7.5h5v10M7 7.5h1M7 10.5h1M7 13.5h1M13 10.5h1M13 13.5h1',
  settings: 'M10 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 2v2.5M10 15.5V18M2 10h2.5M15.5 10H18M4.3 4.3l1.8 1.8M13.9 13.9l1.8 1.8M4.3 15.7l1.8-1.8M13.9 6.1l1.8-1.8',
};

/** `also`: other paths that light this item up (client Settings covers /team and /integrations too). */
export type NavItem = { href: string; label: string; icon: string; also?: string[] };

export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav>
      {items.map((it) => {
        const on = it.also ? it.also.some((p) => path.startsWith(p)) : it.href === '/' ? path === '/' : it.href === '/settings' ? path === '/settings' || path.startsWith('/settings/billing') : path.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} className={on ? 'is-on' : ''}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d={ICONS[it.icon]} />
            </svg>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
