"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Home, Users, ChevronLeft, ChevronRight, PlaySquare, ShieldAlert, LayoutDashboard, Activity, Brain, GitBranch, Database, Bell } from "lucide-react";
import { useAuthStore } from "@/features/auth/store/useAuthStore";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface SidebarProps {
  role?: string;
}

const Sidebar = ({ role: propsRole }: SidebarProps) => {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const role = propsRole || user?.role;
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Determine elegant role text
  let roleDisplayName = "Guest";
  if (role === "ADMIN") roleDisplayName = "Administrator";
  if (role === "INVESTIGATOR") roleDisplayName = "Investigator";
  if (role === "MLE") roleDisplayName = "ML Engineer";
  if (role === "OPS") roleDisplayName = "Operations";

  // Dynamic Dashboard Link based on role
  const dashboardHref = role === "ADMIN" ? "/admin" : (role === "INVESTIGATOR" ? "/investigator" : (role === "MLE" ? "/mle" : (role === "OPS" ? "/platform" : "/")));

  const defaultLinks = [
    { href: dashboardHref, label: "Dashboard", icon: role === "ADMIN" ? LayoutDashboard : Home },
  ];

  const investigatorLinks = [
    { href: "/investigator/queue", label: "Review Queue", icon: ShieldAlert },
    { href: "/investigator/alerts", label: "Alerts Inbox", icon: Bell },
  ];

  const adminLinks = [
    { href: "/admin/users", label: "User Management", icon: Users },
    { href: "/admin/simulator", label: "Chaos Simulator", icon: PlaySquare },
    { href: "/admin/ai-control", label: "AI Control Room", icon: Brain },
  ];

  const mleLinks = [
    { href: "/mle", label: "Command Center", icon: Activity },
    { href: "/mle/models", label: "Model Routing", icon: GitBranch },
    { href: "/mle/drift", label: "Drift Monitor", icon: Brain },
    { href: "/mle/pipeline", label: "Ingestion Pipeline", icon: Database },
  ];
  
  const opsLinks = [
    { href: "/platform/telemetry", label: "System Health", icon: Activity },
    { href: "/platform/rules", label: "Rules Engine", icon: Database },
    { href: "/platform/dlq", label: "DLQ Manager", icon: ShieldAlert },
  ];

  // Compose links based on role
  let allLinks = [...defaultLinks];
  if (role === "ADMIN") {
    allLinks = [...allLinks, ...adminLinks];
  } else if (role === "INVESTIGATOR") {
    allLinks = [...allLinks, ...investigatorLinks];
  } else if (role === "MLE") {
    allLinks = [...allLinks, ...mleLinks];
  } else if (role === "OPS") {
    allLinks = [...allLinks, ...opsLinks];
  }

  return (
    <aside
      className={`relative flex-shrink-0 flex flex-col border-r border-[var(--border)] bg-[var(--bg-surface)] transition-all duration-300 ${
        isCollapsed ? "w-20" : "w-64"
      }`}
    >
      <button
        onClick={() => setIsCollapsed(!isCollapsed)}
        className="absolute -right-3 top-6 flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-sm hover:text-[var(--text-primary)] z-10 transition-colors"
      >
        {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      <nav className="flex flex-col p-4 space-y-2 mt-4 flex-1">
        {allLinks.map((link) => {
          const isActive = pathname === link.href || pathname.startsWith(link.href + "/");
          return (
            <Link
              key={`${link.href}-${link.label}`}
              href={link.href}
              className={`flex items-center rounded-lg py-3 font-medium transition-all ${
                isCollapsed ? "justify-center px-0" : "px-4 gap-3"
              } ${
                isActive
                  ? "bg-[var(--color-brand-accent)]/10 text-[var(--color-brand-accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              }`}
              title={isCollapsed ? link.label : undefined}
            >
              <link.icon className="h-5 w-5 flex-shrink-0" />
              {!isCollapsed && <span className="text-sm truncate">{link.label}</span>}
            </Link>
          );
        })}
      </nav>

      {/* Role Badge Footer area */}
      <div className={`p-4 border-t border-[var(--border)] transition-all flex items-center ${isCollapsed ? 'justify-center' : 'justify-start'}`}>
        {isCollapsed ? (
          <div className="w-8 h-8 rounded-full bg-[var(--bg-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)]">
            <span className="text-xs font-mono">{role?.substring(0, 1) || "?"}</span>
          </div>
        ) : (
          <div className="flex items-center gap-3 w-full overflow-hidden">
            <Avatar className="h-9 w-9 shrink-0">
              <AvatarImage src={user?.avatarUrl || undefined} alt={user?.firstName} />
              <AvatarFallback>{user?.firstName?.[0] || "U"}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col flex-1 overflow-hidden">
              <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                {user?.firstName ? `${user.firstName} ${user.lastName}` : "User"}
              </span>
              <Badge variant="outline" className="mt-1 w-max bg-[var(--bg-main)] text-[var(--text-secondary)] border-[var(--border)] py-0.5 px-2 text-[10px] font-mono tracking-wider">
                {roleDisplayName}
              </Badge>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

export default Sidebar;