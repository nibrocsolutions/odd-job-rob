import Link from "next/link";

const links = [
  { href: "/services", label: "Services" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/office", label: "Office" },
];

export function SiteHeader({ current }: { current?: string }) {
  return (
    <header className="site-header">
      <Link className="wordmark" href="/">
        Odd Job Rob
      </Link>
      <nav className="site-nav" aria-label="Site">
        {links.map((link) => (
          <Link key={link.href} href={link.href} aria-current={current === link.href ? "page" : undefined}>
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        Odd Job Rob is a <a href="https://nibrocsolutions.com">nibrocsolutions</a> company.
      </p>
      <p className="fine">Small jobs, handled by one person. nibrocsolutions.com</p>
    </footer>
  );
}
