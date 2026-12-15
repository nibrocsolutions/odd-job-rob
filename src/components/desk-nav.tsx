"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/office", label: "Today" },
  { href: "/office/jobs", label: "Jobs" },
  { href: "/office/customers", label: "Customers" },
  { href: "/office/payments", label: "Payments" },
  { href: "/office/profile", label: "Profile" },
  { href: "/office/admin", label: "Admin" },
];

export function DeskNav() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Office">
      {tabs.map((tab) => {
        const current = tab.href === "/office" ? path === "/office" : path.startsWith(tab.href);
        return (
          <Link key={tab.href} href={tab.href} aria-current={current ? "page" : undefined}>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
