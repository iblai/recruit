import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { AdTags } from "@/components/landing/ad-tags";
import { LandingForm } from "@/components/landing/landing-form";
import type { AdTags as Tags } from "@/lib/recruit/ad-tags";
import {
  eventIsOpen,
  eventWhen,
  isHttps,
  submissionUrl,
  type LandingPage,
} from "@/lib/recruit/landing-pages";
import type { Branding } from "@/lib/recruit/public-page";

// The chat sits in a card a conversation fits in.
const CHAT_FRAME = "mt-8 h-[34rem] w-full rounded-2xl border border-gray-200 bg-white shadow-sm";

/**
 * A landing page as visitors see it (pub-01, pub-02): the institution's band, the copy, Recruit's
 * chat once it is set up, and the form beside them on a large screen, last on a phone. Rendered by
 * the server on `/p/…`, and as the editor's `preview`, which shows the chat's place and sends
 * nothing.
 */
export function LandingPageView({
  page,
  platform,
  branding,
  chatSrc,
  tags,
  preview = false,
  sample = false,
}: {
  page: LandingPage;
  platform: string;
  branding: Branding;
  /** The chat's address; none when the platform has no Recruit. */
  chatSrc?: string;
  /** The platform's ad tags, which load only once the visitor allows them; never in the preview. */
  tags?: Tags;
  preview?: boolean;
  /** The community platform's sample: the form sends nothing and says so. */
  sample?: boolean;
}) {
  const t = useTranslations("landing");
  const accent = branding.accentColor;
  const hero = isHttps(page.heroImageUrl.trim()) ? page.heroImageUrl.trim() : "";
  // Inside the editor the page is a part of another, which has its own main and heading.
  const Main = preview ? "div" : "main";
  const Headline = preview ? "h2" : "h1";
  const te = useTranslations("events");
  const tl = useTranslations("lessons");
  // An event shows its date in its own zone, and closes its form after the deadline (pub-24, pub-25).
  const when = page.event ? eventWhen(page.event) : "";
  const closed = !!page.event && !!when && !eventIsOpen(page.event);

  return (
    <div className="min-h-full bg-[#f7f8fa] text-gray-900">
      <BrandBand branding={branding} />

      <Main className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12 lg:py-16">
        <section className="min-w-0">
          <Headline className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl lg:text-5xl">
            {page.headline}
          </Headline>
          {page.subheadline ? (
            <p className="mt-4 text-lg leading-8 text-gray-600">{page.subheadline}</p>
          ) : null}
          {when ? (
            <p className="mt-6 text-[15px] leading-6 text-gray-800">
              <span className="font-semibold">{when}</span>
              {page.event?.place ? (
                <>
                  <br />
                  <span className="text-gray-600">{page.event.place}</span>
                </>
              ) : null}
            </p>
          ) : null}
          {/* A taster course: numbered lessons, the first open (tst-08). */}
          {page.course ? (
            <ol aria-label={tl("title")} className="mt-8 grid grid-cols-1 gap-3">
              {page.course.lessons.map((lesson, i) => (
                <li key={i}>
                  <details
                    open={i === 0}
                    className="group rounded-2xl border border-gray-200 bg-white shadow-sm"
                  >
                    <summary className="flex cursor-pointer list-none items-start gap-3 rounded-2xl px-5 py-4 text-[15px] font-semibold text-gray-900 focus-visible:ring-2 focus-visible:ring-gray-400 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                      <span className="text-gray-600 tabular-nums">{i + 1}.</span>
                      <span className="min-w-0 flex-1 break-words">{lesson.title}</span>
                      <ChevronDown
                        className="mt-0.5 size-4 shrink-0 text-gray-600 transition-transform group-open:rotate-180"
                        aria-hidden
                      />
                    </summary>
                    <div className="space-y-3 px-5 pb-5 text-base leading-7 break-words text-gray-700">
                      {lesson.body.map((paragraph, j) => (
                        <p key={j}>{paragraph}</p>
                      ))}
                      {lesson.question ? (
                        <p className="border-t border-gray-100 pt-3 text-[15px] text-gray-600">
                          <span className="font-medium text-gray-800">{tl("think")}</span>{" "}
                          {lesson.question}
                        </p>
                      ) : null}
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          ) : null}
          {chatSrc && preview ? (
            <div
              data-testid="chat-frame"
              className={`${CHAT_FRAME} flex flex-col items-center justify-center gap-1 px-6 text-center`}
            >
              <span className="text-sm font-medium text-gray-700">{t("ask")}</span>
              <span className="text-xs text-gray-600">{t("askBody")}</span>
            </div>
          ) : chatSrc ? (
            <iframe
              data-testid="chat-frame"
              src={chatSrc}
              title={t("ask")}
              loading="lazy"
              className={CHAT_FRAME}
            />
          ) : null}
          {hero ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={hero}
              alt=""
              className="mt-8 aspect-[16/10] w-full rounded-2xl object-cover shadow-sm"
            />
          ) : null}
          {page.body.length ? (
            <div className="mt-6 space-y-3 text-base leading-7 text-gray-700">
              {page.body.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
          ) : null}
          {page.highlights.length ? (
            <ul className="mt-8 grid grid-cols-1 gap-3">
              {page.highlights.map((highlight, i) => (
                <li key={i} className="flex items-start gap-3 text-[15px] text-gray-800">
                  <span
                    className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: accent }}
                    aria-hidden
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  {highlight}
                </li>
              ))}
            </ul>
          ) : null}
          {page.program || page.term ? (
            <p className="mt-8 flex flex-wrap gap-2 text-xs font-medium text-gray-600">
              {[page.program, page.term].filter(Boolean).map((chip) => (
                <span key={chip} className="rounded-full bg-white px-2.5 py-1 ring-1 ring-gray-200">
                  {chip}
                </span>
              ))}
            </p>
          ) : null}
        </section>

        <section className="relative min-w-0 lg:sticky lg:top-8 lg:self-start">
          {closed ? (
            <p className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-600 shadow-sm">
              {te("closed")}
            </p>
          ) : (
            <LandingForm
              page={page}
              action={submissionUrl(platform, page.slug)}
              accent={accent}
              preview={preview}
              sample={sample}
            />
          )}
        </section>
      </Main>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 pb-10 text-xs text-gray-600 sm:px-6">
        <span>
          {branding.name}
          {branding.contactEmail ? (
            <>
              {" · "}
              <a href={`mailto:${branding.contactEmail}`} className="underline underline-offset-2">
                {branding.contactEmail}
              </a>
            </>
          ) : null}
        </span>
        <span>
          {t.rich("poweredBy", {
            link: (chunks) => (
              <a href="https://ibl.ai" className="font-medium underline underline-offset-2">
                {chunks}
              </a>
            ),
          })}
        </span>
        {tags ? <AdTags tags={tags} platform={platform} institution={branding.name} /> : null}
      </footer>
    </div>
  );
}

/**
 * The institution's band (pub-01): its logo and name, and "Admissions", in white on the accent,
 * which `pageBranding` keeps dark enough for it; also the Branding tab's preview.
 */
export function BrandBand({ branding }: { branding: Branding }) {
  const t = useTranslations("landing");
  const accent = branding.accentColor;
  return (
    <header
      className="text-white"
      style={{ background: `linear-gradient(135deg, ${accent} 0%, ${shade(accent)} 100%)` }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {branding.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logoUrl}
              alt=""
              className="h-8 w-auto max-w-[9rem] rounded bg-white/90 p-1"
            />
          ) : null}
          <span className="truncate text-sm font-semibold tracking-wide uppercase">
            {branding.name}
          </span>
        </div>
        {/* An outline, not a lighter fill: the text stays on the accent it was measured on. */}
        <span className="shrink-0 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-white/50 ring-inset">
          {t("admissions")}
        </span>
      </div>
    </header>
  );
}

/** `hex` a quarter darker, for the band's gradient. */
function shade(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number) => Math.round(((n >> shift) & 0xff) * 0.75);
  return `#${[16, 8, 0].map((s) => channel(s).toString(16).padStart(2, "0")).join("")}`;
}
