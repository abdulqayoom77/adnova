import {
  BarChart3,
  Clapperboard,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  Library,
  Lightbulb,
  ListChecks,
  MessageSquareText,
  Plug,
  Settings,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";

export interface NavItem {
  readonly label: string;
  readonly icon: LucideIcon;
  /** Present only for screens that exist. Unbuilt modules render as disabled "Soon" items. */
  readonly href?: Route;
}

export interface NavSection {
  readonly title: string;
  readonly items: readonly NavItem[];
}

export const appNavigation: readonly NavSection[] = [
  {
    title: "Workspace",
    items: [
      { label: "Overview", icon: LayoutDashboard, href: "/app" },
      { label: "Research Library", icon: Library },
      { label: "AI Intelligence", icon: Sparkles },
      { label: "Campaigns", icon: FolderKanban },
      { label: "Creative Concepts", icon: Lightbulb },
      { label: "Production", icon: ListChecks },
      { label: "Assets & Videos", icon: Clapperboard },
      { label: "Reviews & Approvals", icon: MessageSquareText },
      { label: "Performance", icon: BarChart3 },
    ],
  },
  {
    title: "Management",
    items: [
      { label: "Team", icon: Users, href: "/app/team" },
      { label: "Integrations", icon: Plug },
      { label: "Billing", icon: CreditCard },
      { label: "Settings", icon: Settings },
    ],
  },
];
