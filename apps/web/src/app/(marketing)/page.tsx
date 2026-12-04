import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Library,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

const workflow = [
  "Research",
  "Intelligence",
  "Planning",
  "Production",
  "Review & approval",
  "Performance",
] as const;

const pillars: readonly { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: Library,
    title: "Research",
    description: "Collect competitor ads and references into organised, searchable boards.",
  },
  {
    icon: Sparkles,
    title: "Intelligence",
    description:
      "Break creatives down into hooks, angles and structure, then turn them into briefs.",
  },
  {
    icon: ClipboardList,
    title: "Operations",
    description: "Assign production, track versions and collect timestamped client approvals.",
  },
  {
    icon: BarChart3,
    title: "Performance",
    description: "Connect results back to the concepts and versions that produced them.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-40 mx-auto h-[28rem] max-w-4xl rounded-full bg-primary/15 blur-3xl"
        />
        <div className="relative mx-auto max-w-6xl px-6 pt-24 pb-20 sm:pt-32">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden />
            The Creative Operations &amp; Intelligence Platform
          </p>
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-6xl">
            Every creative. Every campaign. One workspace.
          </h1>
          <p className="mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
            Research, develop, manage and measure your advertising creatives with one connected
            platform — built for brands, agencies and creative teams.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href={routes.signUp}>
                Start free <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="#platform">Explore the platform</Link>
            </Button>
          </div>
        </div>
      </section>

      <section id="platform" aria-labelledby="platform-heading" className="border-t">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <h2 id="platform-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
            One connected workflow, from first idea to winning creative
          </h2>
          <ol className="mt-8 flex flex-wrap gap-2" aria-label="Workflow stages">
            {workflow.map((stage, index) => (
              <li
                key={stage}
                className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
              >
                <span className="font-mono text-xs text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {stage}
              </li>
            ))}
          </ol>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {pillars.map(({ icon: Icon, title, description }) => (
              <article key={title} className="rounded-xl border bg-card p-6">
                <Icon className="size-5 text-primary" aria-hidden />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="cta-heading" className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-6 py-20 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="cta-heading" className="text-2xl font-semibold tracking-tight">
              Bring your creative operation into one place.
            </h2>
            <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
              {["Multi-brand workspaces", "Role-based team access", "Client-ready approvals"].map(
                (item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-success" aria-hidden />
                    {item}
                  </li>
                ),
              )}
            </ul>
          </div>
          <Button asChild size="lg">
            <Link href={routes.signUp}>Create your workspace</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
