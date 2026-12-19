# Storytiva

**An open-source workspace that helps authors spend less effort managing a book and more time writing it.**

Storytiva is an early-stage project for authors who want one dependable place to capture ideas, organize a manuscript gradually, return to their last writing session, and export their work. The product is designed for a bilingual Spanish-English market.

> **Project status:** Core writing loop in progress: email sign-in, book creation, chapter editor, cloud autosave, local draft recovery, last-position persistence, version history, a quick-capture idea inbox, inserting ideas into the open chapter, and chapter creation, renaming, reordering, navigation, and reversible archiving, plus Markdown and Word export.

## Product direction

The MVP focuses on the everyday work around a manuscript:

- Create a book project and return to the last active passage.
- Write in chapters and sections with visible save status.
- Capture loose ideas without first assigning a title, chapter, or tag.
- Reorder chapters and move ideas into the manuscript.
- Resume at the saved cursor and open **Retomar escritura** to see recent inbox ideas and save a next step for the book.
- Keep named versions and restore an earlier version safely.
- Export the manuscript and notes to DOCX and Markdown.

AI assistance is optional and should present suggestions separately so the author remains in control of the manuscript.

## Roadmap

| Capability | Planned priority | Direction |
| --- | --- | --- |
| Outline Generator | P1 | Available: compare two proposals, edit and reorder them, and append selected chapters after approval. |
| Writing Studio | P1 | Import a DOCX or Markdown draft and convert it into an editable book structure while preserving the source. |
| Niche Hunter | P2 | Available: record and compare sourced findings by topic and market. |
| Book Formatter | P2 | Available: preview the active manuscript, configure typography and front matter, and export EPUB or print to PDF. |
| Cover Generator | P3 | Available: customize and export Kindle front covers and full KDP paperback covers from genre templates or author-provided artwork. |
| Book Trailers | P3 | Prepare an author-approved storyboard and short promotional video. |

Roadmap inclusion is not a promise of immediate availability or guaranteed market, sales, or ranking data.

## Local setup

Requirements: Node.js 20.9 or newer and npm 10.9.2.

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and set the project URL, publishable key, and site URL.
3. Run the SQL files in `supabase/migrations/` in filename order. If the initial book schema is already installed, run only the newer migration that has not been applied.
4. In Supabase Authentication URL Configuration, add `http://localhost:3000/auth/callback` to the allowed redirect URLs. Set the production callback URL after deployment.
5. Install and start the app:

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`. Sign in with a magic link, create a book, start writing, capture unsorted ideas from the editor, and insert them into the open chapter when ready. Supabase Auth email delivery limits may apply until custom SMTP is configured.

## Brand and home page

Storytiva belongs to the Hilvana family: the same type (Bricolage Grotesque for titles, Atkinson Hyperlegible Next for text), ink `#13233a` and linen ground `#edf0f2`, with its own terracotta accent `#a8481f` (5.8:1 on white) and `#e08a5c` on the navy ground. Manuscripts and previews use Literata. Fonts are served by `next/font` from the site itself, so no page loads anything from Google. The motif is the cover wrap with its spine, bleed line and crop marks, which the icon (`app/icon.svg`) and the home page share.

The home page (`/`) is public; signed-in writers go straight to their books. The public address is `https://storytiva.jorgegrajales.dev`; a self-hosted copy sets `NEXT_PUBLIC_SITE_URL` to its own https address, which also feeds the canonical link and Open Graph tags. When the site moves to that address, add it to the Supabase Auth URL configuration (Site URL and redirect URLs) so magic links land there.

## Deploying to Cloudflare

Storytiva runs on Cloudflare Workers through the [OpenNext adapter](https://opennext.js.org/cloudflare). `wrangler.jsonc` names the Worker `storytiva`, serves it on the custom domain `storytiva.jorgegrajales.dev`, and sets the server-side settings (`STORYTIVA_SIGNUPS=invite`, AI off). `npm run preview` builds and runs it locally in the Workers runtime; `npm run deploy` builds and publishes it.

The bundle is about 3.2 MiB compressed, above the Workers Free limit of 3 MiB, so the account needs Workers Paid.

To publish from GitHub, create a `production` environment in the repository settings with:

- variables `NEXT_PUBLIC_SITE_URL` (`https://storytiva.jorgegrajales.dev`), `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` of the production Supabase project;
- secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, Workers Routes: Edit and DNS: Edit on the `jorgegrajales.dev` zone) and `CLOUDFLARE_ACCOUNT_ID`.

Then run **Deploy** from the Actions tab. In Supabase, set the Site URL to `https://storytiva.jorgegrajales.dev`, add `https://storytiva.jorgegrajales.dev/auth/callback` to the redirect URLs, apply every migration in `supabase/migrations/`, and configure custom SMTP so sign-in emails are not held to Supabase's default sending limit.

## Book journey

Each book page shows the same five steps in order: **Nicho**, **Esquema**, **Escritura**, **Formato** and **Portada**. The current step is highlighted and a step reports only what the saved book proves, such as the number of niche findings or active chapters. Format and cover keep no saved state yet, so they never claim progress. Steps are suggestions: the author can open any step at any time and come back. Draft import lives inside **Escritura**, and Book Trailers stays outside the journey as an extra.

A new author with an empty library is offered an example book ("Ejemplo · Un huerto en el balcón") with one written chapter and a three-chapter outline. It opens with a short guided tour of the five steps that needs no AI; authors who already have books can open it from a link under their library. Escape or "Saltar recorrido" closes it.

## Outline Generator

Open **Esquema** from a book. Enter a topic, intended reader and objective to generate two variants in the book's language. Review them, edit titles and writing guides, reorder chapters, and select which chapters to add. Approval appends new chapters with editable writing guides. The proposals are held while the page stays open. See [the decision on the eight-chapter limit](docs/adr/0003-outline-chapter-limit.md).

Templates work locally without an API key. The **Generar con IA** button uses the configured AI provider (see below) and sends only the entered brief, the requested chapter count and the book's language. Apply the outline migration before using the append action.

## AI connection points

AI is optional. Outline proposals and selection summaries say before they run what they send and where. This repository does not run paid services itself; it connects to one of two providers, configured on the server:

- **Storytiva Cloud** (`STORYTIVA_CLOUD_URL`, `STORYTIVA_CLOUD_SECRET`): the hosted service run by Storytiva's maintainers, which applies plans, monthly allowances, spending caps and licenses. The core calls it server to server with the author's user id and the action's instructions and input. Its API is `POST /v1/ai`, `GET /v1/quota`, `POST /v1/license` and `DELETE /v1/license`; the **Plan e IA** page (`/account`) shows the plan and accepts a license key.
- **Your own OpenAI-compatible provider** (`STORYTIVA_AI_BASE_URL`, `STORYTIVA_AI_API_KEY`, `STORYTIVA_AI_MODEL`): for self-hosting. Requests go to `/chat/completions`; nothing is counted or capped by Storytiva.

`STORYTIVA_AI=test` with `STORYTIVA_AI_TEST_USER_ID` enables AI for one account; `STORYTIVA_AI=on` for everyone.

## Writing Studio

Open **Writing Studio** from a book. Upload a Markdown or DOCX file, choose which heading level starts each chapter and review the extracted text and titles. Confirm to append editable chapters and keep the exact input file under **Archivos originales**. Initial limits are 256 KiB per source, 100,000 characters, 3,000 text blocks and 40 chapters. Import preserves text and recognized headings. Advanced formatting, images and Word layout remain available in the original.

## Niche Hunter

Open **Niche Hunter** from a book to record evidence about demand, competition, reader needs and opportunities. Each record has a topic, market, source link, observation date, confidence assigned by the author, and a label for observation, estimate or hypothesis. The summary groups findings and can be filtered by topic and market. Consult sources directly using the catalog link or enter evidence from another source.

For optional inline catalog lookup, set `STORYTIVA_OPEN_LIBRARY_CONTACT` to your application's contact email. Register your use case and follow the [Open Library API guidelines](https://openlibrary.org/developers/api). Storytiva sends search terms only on request, limits results to eight and configures revalidation after one hour. Catalog results are bibliographic comparables. Amazon BSR, sales, royalties and demand estimates require separately sourced evidence.

### Amazon.com pilot

The default Amazon.com pilot uses assisted capture without an API subscription. Search Amazon from Niche Hunter, open a paperback, and paste the product link and Best Sellers Rank lines. Review the ASIN and extracted categories, optionally enter a USD price, select the observation date, and save. If parsing misses a category, add it manually. The original Amazon product remains the source. Observations are private to the book and the history compares the same ASIN and normalized category across dates. Saving the same ASIN, category and date updates that day's record. Apply the Amazon manual observations migration before using the form.

Keepa is an optional provider for the pilot. Validate coverage with `cat coloring book` and `libro de colorear de gatos`. Record how many returned comparables have a new-offer price, a BSR and a prior BSR from the same category. A Keepa result can be saved as sourced competition evidence. A BSR is relative, and the pilot does not convert it into units sold or royalties.

Set the server-side `STORYTIVA_KEEPA_API_KEY` and `STORYTIVA_KEEPA_PILOT_USER_ID` (the authorized Supabase Auth user UUID) only once Keepa access and rights to store/display the data in the intended pilot are confirmed. Confirm commercial reuse rights before expanding to customer accounts. Each submitted search uses Keepa's keyword endpoint and examines up to 20 returned products. It retains only entries whose binding is explicitly Paperback. Prices are in USD, data dates come from Keepa, and historical ranks are shown when a distinct recorded point exists on or before 30 days ago in the same category. Coverage for Kindle and other marketplaces is a separate validation step. [Keepa API](https://keepa.com/api-docs/product-search.html)

## Book Formatter

Open **Book Formatter** from a book, change the settings and update the preview. The check reports empty chapters and unsupported editor formatting before export. It uses active chapters in manuscript order. EPUB contains a navigation document even when the visible table of contents is omitted. For PDF, use the browser print dialog and confirm paper size, margins and page breaks in its final preview. This version produces an interior proof with no bleed, running headers or automatic page numbers. It does not certify printer acceptance.

For a paperback interior, select **Interior KDP · tapa blanda sin sangrado** and update the preview. Save the base PDF in the browser with its headers and footers disabled. Reopen that file in **Preparar o validar PDF para KDP**. The initial profile is black ink on white paper with no bleed, and supports 8.5 × 11, 6 × 9 and 5 × 8 inches. Hilvana runs locally, normalizes page dimensions and margins, removes annotations, bookmarks and metadata, then checks the resulting copy. Completing a short interior with blank pages to reach the minimum requires selecting the option and adds at most ten trailing blank pages. Check any blank pages already in the source, since the limit applies to consecutive blank pages in the final PDF. The KDP download is available when the local check finds no errors or unresolved transparency or metadata. Files up to 50 MiB are supported. Confirm the final result with Amazon Print Previewer. [Official paperback submission guidelines](https://kdp.amazon.com/en_US/help/topic/G201857950).

## Cover Generator

Open **Portada** from a book. Choose a style, compare three variants, and edit the title, subtitle and author. An optional PNG, JPEG or WebP illustration is processed locally. Confirm publication rights before downloading a design that uses an uploaded illustration. The Kindle eBook option exports a 1600 × 2560 JPEG. The digital option exports a 1800 × 2700 PNG. Settings are kept while the page stays open.

The **Tapa blanda KDP** option builds the full paperback cover (back, spine and front) as a one-page PDF at 300 ppi. Enter the trim size, paper and the page count of the final interior PDF. For the spine geometry, an odd interior PDF page count is rounded up to the next even number before multiplying by KDP's paper thickness (0.002252 in for white paper and standard color, 0.0025 in for cream, 0.002347 in for premium color), and the sheet adds 0.125 in of bleed on every outside edge. Storytiva draws spine text only when the entered interior count is at least 80 pages. The back cover text stays above the 2 × 1.2 in area where KDP prints the barcode. The preview can show the trim, spine folds, safe area and barcode area; guides never go into the PDF. Page counts outside KDP's range for the trim and paper are refused. Hardcover covers are a later step.

## Quality checks

Run `npm test` on Node 22.17 or later to check manuscript exports. GitHub Actions also checks migrations, ownership and data integrity in PostgreSQL. See the [risk analysis and browser checklist](docs/qa-risk-analysis.md).

To run the browser regression for **Resumir selección**:

```bash
npm ci
npx playwright install --only-shell chromium
npm run test:browser
```

For a separate risk-based browser review, run `npm run e2e:validations`. See the [independent inspector guide](e2e-validations/INSPECTORES.md) and [coverage matrix](e2e-validations/COBERTURA.md).

The suite starts Storytiva on port 3147 and fake services on port 3148 (loopback only). It uses a fictional manuscript, a simulated Supabase session and a local stand-in for OpenAI. It needs no secrets or real accounts. It checks consent and the exact server-side provider payload, discarding without changes, and insertion with autosave after the author confirms. It does not test Supabase Auth/RLS or OpenAI itself.

## Security and data

**Closed beta.** Set `STORYTIVA_SIGNUPS=invite` and turn off "Allow new users to sign up" in Supabase (Authentication → Sign In / Providers). Invite people from Authentication → Users → Invite user; only they get a sign-in link. The sign-in form answers every email the same way, so it does not reveal who has an account. Leave the variable empty for open sign-ups.

**Deleting data.** Your account page lets an author delete one book (after a confirmation box) or their whole account (after typing their email). Book deletion relies on the books RLS policy; account deletion calls `public.delete_my_account()` from migration `202612170001_account_deletion.sql`, which removes the auth user, and every table cascades from it. A Storytiva Cloud license is unlinked first. Drafts kept in the browser's IndexedDB stay on that device until browser data is cleared.

**Legal pages.** `/terminos` and `/privacidad` exist and are linked from sign-in, the home page and the footer; they show a placeholder and are not indexed until their text is published.

**Headers.** `next.config.ts` sends `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`, a strict referrer policy, a restrictive Permissions-Policy and HSTS, and drops `X-Powered-By`.

The Supabase migration enables row-level security and scopes book records, chapters, ideas, positions, and versions to their owner. The Supabase service-role key is not used by the application. Local unsaved drafts are held in this browser's IndexedDB; clearing browser data removes those local copies. Automatic checkpoints are created at most once every fifteen minutes per chapter, named milestones can be created from the editor, and restoring a version first saves the current text as a recovery point.

The `202612110001_keepalive.sql` migration adds `public.keepalive()`, and `202612190001_keepalive_heartbeat.sql` makes it write one row to `public.keepalive_log` on each call (rows older than 30 days are removed), because a call that touched no table was not enough to keep a free Supabase project from being paused. A scheduled job calls `POST /rest/v1/rpc/keepalive` with the publishable key every few hours; the anonymous role still cannot read or write any table.

## Product principles

- **The author owns the work.** Generated text is a proposal; it never replaces accepted writing without explicit approval.
- **Writing should be easy to resume.** Open a project at the active editor or last point of work.
- **Organization can happen gradually.** Authors can capture ideas before deciding where they belong.
- **The manuscript is critical data.** Saving, recovery, versions, and export are core product concerns.
- **AI stays optional and understandable.** Context, estimated cost, and controls should be visible before a generation task.

## License

Storytiva's core (this repository: the editor, formatting and KDP export) is free software under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`). If you run a modified version as a network service, you must offer its source code to the people who use it.

Versions up to commit `fc71021` (9 December 2026) were published under the MIT License and remain available under it.

Paid hosted services (hosted AI with spending caps, licenses, batch generation and niche data) are not part of this repository. The core talks to them through documented connection points, and self-hosters can use their own providers instead.
