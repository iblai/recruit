# Contract: the public side and the per-request policy

## The per-request content policy (`proxy.ts`)

For every page (not static files, not the tool endpoints), per request, keeping nothing between
requests but the platform settings it reads:

| Pages                                                                    | Policy                                                                                                                   |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| every page                                                               | the SDK's nonce-based policy (`applyCsp`), enforced outside development; the platform's media bucket allowed for uploads |
| the signed-in app (`/`, `/platform/*`, the sign-in landings, `/error/*`) | `frame-ancestors 'none'`                                                                                                 |
| `/chat/<platform>`                                                       | `frame-ancestors 'self'` plus the sites under `apps.recruit.websiteOrigins`                                              |
| `/p/<platform>/<slug>`                                                   | the Google and Meta hosts only when that platform set tags (framing left open for the embed snippet)                     |

Every response, pages, files and tool endpoints alike, also carries `X-Content-Type-Options:
nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy: camera=(),
geolocation=(), microphone=(), payment=()` (`next.config.ts`), and no `X-Frame-Options`, which
would override the frame rules above.

For the chat and landing pages it reads the platform's public settings once and forwards them to
the page in a request header; it reads nothing else, and no session.

Every answer the platform gives to a public read, the settings' and the form's, is kept 60 seconds
in the server's memory and shared by every request in that time (constitution II, 3.1.0); a read
that fails is never kept, and no copy older than 60 seconds is served.

## `/p/[tenantKey]/[slug]`

- Reads, with no credential: the platform's public form read (accepted only when `app` is
  `recruit`), kept as above, and the settings the proxy forwarded.
- Renders: the institution's band, the copy, the event (in its own zone) or the course's lessons,
  the form, the chat when Recruit is set up, the ad-tag line when the platform set tags, the footer.
- Metadata: title "<title> · <institution>", description, Open Graph image (the hero); an
  unavailable page reads "Page not available" and is noindex.
- States:

| State                                                              | Shows                                                                |
| ------------------------------------------------------------------ | -------------------------------------------------------------------- |
| published, in recruit's scope                                      | the page                                                             |
| unknown address, a draft, another app's form, an inactive platform | "This page is not available" (hints at nothing)                      |
| the platform fails or throttles, and no answer is kept             | "This page can’t load right now. Please try again in a few minutes." |
| the community platform                                             | the sample's page; its form and chat send nothing and say so         |

- The form posts from the visitor's browser to the platform's public route with the answers, the
  `email_consent` system answer, up to eight utm tags and click ids (click ids first), the page
  address and the honeypot field.

## `/chat/[tenantKey]`

- Query: `page=<slug>` (the visitor came from that page), `frame=page` (inside a landing page; no
  band), `embed=true` (the launcher's panel).
- Renders the SDK's chat as Recruit for an anonymous visitor (no staff session rides along), with
  the AI notice, the greeting and four starters; title "Chat with admissions · <institution>",
  noindex. No Recruit, or an unknown platform: "This chat is not available".

## `/embed.js`

`<script src="<recruit>/embed.js" data-platform="<platform>" async></script>`, with optional
`data-label` ("Ask admissions") and `data-color` (#0058cc): a button at the bottom right toggles a
panel (up to 400 × 640) showing `/chat/<platform>?embed=true`; without `data-platform` it logs
"Recruit: the embed script needs a data-platform attribute." and shows nothing. Only the listed
sites can show the chat (the policy above).

## Ad tags on a landing page

Load only after the visitor chooses Allow in the footer line (kept on that device; No thanks loads
nothing), never for a staff session in that browser, never in the editor's preview. They report
the page view and one lead per submission the platform filed as new; no form answer reaches them.
