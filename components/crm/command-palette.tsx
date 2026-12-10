"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Bot,
  CalendarCheck2,
  ChartColumn,
  ClipboardList,
  Gauge,
  Globe,
  Inbox,
  MessagesSquare,
  Plus,
  School,
  Settings,
  Sparkles,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useAdminMode } from "@/components/crm/admin-mode";
import { useSession } from "@/hooks/use-session";
import { useSearchQuery } from "@/lib/crm/api";
import { apiErrorMessage } from "@/lib/crm/errors";
import { dealValue, formatCurrency } from "@/lib/crm/format";

export type PageKey =
  | "home"
  | "funnel"
  | "prospects"
  | "schools"
  | "applications"
  | "activities"
  | "pages"
  | "tags"
  | "needsYou"
  | "conversations"
  | "scoreboard"
  | "recruit"
  | "settings";

/** Recruit's pages as the sidebar, the palette and the breadcrumbs name them (FR-014). */
export const PAGES: { key: PageKey; path: string; icon: LucideIcon; adminOnly?: boolean }[] = [
  { key: "home", path: "", icon: Sparkles },
  { key: "funnel", path: "/dashboard", icon: ChartColumn },
  { key: "prospects", path: "/prospects", icon: Users },
  { key: "schools", path: "/schools", icon: School },
  { key: "applications", path: "/applications", icon: ClipboardList },
  { key: "activities", path: "/activities", icon: CalendarCheck2 },
  { key: "pages", path: "/landing-pages", icon: Globe },
  { key: "tags", path: "/tags", icon: Tag },
  { key: "needsYou", path: "/needs-you", icon: Inbox },
  { key: "conversations", path: "/conversations", icon: MessagesSquare, adminOnly: true },
  { key: "scoreboard", path: "/scoreboard", icon: Gauge, adminOnly: true },
  { key: "recruit", path: "/recruit", icon: Bot, adminOnly: true },
  { key: "settings", path: "/settings", icon: Settings, adminOnly: true },
];

const CREATE = [
  { key: "newProspect", path: "/prospects?new=1" },
  { key: "newSchool", path: "/schools?new=1" },
  { key: "newApplication", path: "/applications?new=1" },
  { key: "newActivity", path: "/activities?new=1" },
  { key: "newLandingPage", path: "/landing-pages?new=1", adminOnly: true },
] as const;

const PaletteContext = createContext<{ open: () => void }>({ open: () => {} });

export const useCommandPalette = () => useContext(PaletteContext);

/** Keeps what has the focus, so closing hands it back; never the page or a dialog. */
function rememberFocus(ref: { current: HTMLElement | null }) {
  const el = document.activeElement;
  if (el instanceof HTMLElement && el !== document.body && !el.closest('[role="dialog"]'))
    ref.current = el;
}

/** ⌘K / Ctrl+K anywhere on a platform page opens the palette, and closes it again (pal-01). */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback(() => {
    rememberFocus(opener);
    setIsOpen(true);
  }, []);
  const value = useMemo(() => ({ open }), [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        rememberFocus(opener);
        setIsOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <PaletteContext.Provider value={value}>
      {children}
      <CommandPalette
        open={isOpen}
        onOpenChange={setIsOpen}
        finalFocus={() => (opener.current?.isConnected ? opener.current : null)}
      />
    </PaletteContext.Provider>
  );
}

function CommandPalette({
  open,
  onOpenChange,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: () => HTMLElement | null;
}) {
  const t = useTranslations("palette");
  const tn = useTranslations("nav");
  const router = useRouter();
  const { href } = useSession();
  const { adminMode } = useAdminMode();
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  // `currentData`, and nothing until the pause is over: never another query's matches (pal-08).
  const typed = query.trim();
  const settled = typed === q;
  const { currentData, error, isFetching } = useSearchQuery({ q, limit: 6 }, { skip: !open || !q });
  const found = settled && q ? currentData : undefined;

  const go = (path: string) => {
    onOpenChange(false);
    setQuery("");
    router.push(href(path));
  };

  // The commands narrow to what is typed, so ↵ opens the page named.
  const shows = (label: string) => label.toLowerCase().includes(typed.toLowerCase());
  const pageLabel = (key: PageKey) => (key === "pages" ? t("landingPages") : tn(key));
  const creates = CREATE.filter((c) => (!("adminOnly" in c) || adminMode) && shows(t(c.key)));
  const pages = PAGES.filter((p) => (!p.adminOnly || adminMode) && shows(pageLabel(p.key)));

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("title")}
      description={t("description")}
      finalFocus={finalFocus}
      className="max-w-xl sm:max-w-xl"
    >
      <Command shouldFilter={false} label={t("title")} className="rounded-xl">
        <CommandInput
          autoFocus
          placeholder={t("placeholder")}
          value={query}
          onValueChange={setQuery}
        />
        {/* Outside the list: a listbox holds options only. */}
        {settled && q && error ? (
          <p role="alert" className="text-destructive px-3 py-2 text-xs">
            {apiErrorMessage(error)}
          </p>
        ) : null}
        <CommandList label={t("suggestions")} className="max-h-[60vh]">
          {settled && !isFetching && !(q && error) ? (
            <CommandEmpty>{t("noResults")}</CommandEmpty>
          ) : null}
          {found?.persons?.length ? (
            <CommandGroup heading={tn("prospects")}>
              {found.persons.map((p) => (
                <CommandItem
                  key={p.id}
                  value={`person-${p.id}`}
                  onSelect={() => go(`/prospects/${p.id}`)}
                >
                  <Users aria-hidden />
                  <span className="truncate">{p.name}</span>
                  {p.primary_email ? (
                    <span className="text-muted-foreground ml-auto truncate text-xs">
                      {p.primary_email}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {found?.organizations?.length ? (
            <CommandGroup heading={tn("schools")}>
              {found.organizations.map((o) => (
                <CommandItem
                  key={o.id}
                  value={`school-${o.id}`}
                  onSelect={() => go(`/schools/${o.id}`)}
                >
                  <School aria-hidden />
                  <span className="truncate">{o.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {found?.deals?.length ? (
            <CommandGroup heading={tn("applications")}>
              {found.deals.map((d) => (
                <CommandItem
                  key={d.id}
                  value={`application-${d.id}`}
                  onSelect={() => go(`/applications/${d.id}`)}
                >
                  <ClipboardList aria-hidden />
                  <span className="truncate">{d.title}</span>
                  {dealValue(d) > 0 ? (
                    <span className="text-muted-foreground ml-auto text-xs">
                      {formatCurrency(d.lead_value, d.currency)}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {found ? <CommandSeparator /> : null}
          {creates.length ? (
            <CommandGroup heading={t("create")}>
              {creates.map((c) => (
                <CommandItem key={c.key} value={c.key} onSelect={() => go(c.path)}>
                  <Plus aria-hidden /> {t(c.key)}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
          {pages.length ? (
            <CommandGroup heading={t("goTo")}>
              {pages.map((p) => (
                <CommandItem key={p.key} value={`go-${p.key}`} onSelect={() => go(p.path)}>
                  <p.icon aria-hidden /> {pageLabel(p.key)}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}
        </CommandList>
        <div
          aria-hidden
          className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-gray-100 px-3 py-2 text-[11px]"
        >
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">↑</kbd>
            <kbd className="ml-0.5 rounded border border-gray-200 bg-white px-1 font-sans">
              ↓
            </kbd>{" "}
            {t("toMove")}
          </span>
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">↵</kbd>{" "}
            {t("toOpen")}
          </span>
          <span>
            <kbd className="rounded border border-gray-200 bg-white px-1 font-sans">
              {t("escKey")}
            </kbd>{" "}
            {t("toClose")}
          </span>
        </div>
      </Command>
    </CommandDialog>
  );
}
