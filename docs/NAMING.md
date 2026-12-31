# NAMING.md — Brand & Repository Naming Dossier

> **Methodology:** Follows the 7-step metaphor-driven workflow from [glacierphonk/naming](https://github.com/glacierphonk/naming) (Brief → Metaphor Exploration → Candidate Generation → AI-Slop & Anti-Pattern Filter → Availability Check → Weighted Scoring → Final Decision).
> **Selected Name (Provisional):** **Takhti** *(user-selected 2026-12-31; `Kasot` kept as backup pending live domain/npm/GitHub checks)*

---

## Step 1 — Naming Brief

- **One-line function:** A zero-upload, browser-local, open-source suite of deterministic Indian GST, invoice, and MSME paperwork utilities.
- **Audience:** Indian micro/small B2B business owners, freelancers, bookkeepers, CAs/tax practitioners, and developers building Indian GST tooling.
- **Emotional register:** Calm, mechanical, grounded, trustworthy, crisp, quietly Indian-aware (think *brass weight, dark basalt touchstone, clean red-ink ledger margin* — not loud fintech hype).
- **Hard guardrails (forbidden):**
  - No `JellyKit` or derivatives (avoid confusion with `jellykit.site` / `jellykit.net`).
  - No AI-slop suffixes/prefixes: `-ly`, `-ify`, `-ai`, `-io`, `-hub`, `-flow`, `-kit`, `Smart-`, `Auto-`, `Easy-`, `Quick-`, `Turbo-`, `Fin-`, `Tax-`.
  - No scare-tactic compliance words (`NoticeGuard`, `PenaltyShield`, `SafeTax`).
  - No collision with major Indian incumbents (`Tally`, `Zoho`, `Vyapar`, `Khata`, `Hisab`, `Muneem`).
- **Practical constraints:**
  - 2 syllables ideal (max 3), spellable over a phone call or WhatsApp voice note across India.
  - Clean across GitHub repo, npm scope/package (`@kasot/core`), CLI (`kasot`), and domains (`.in`, `.dev`, `.org`, `.app`).

---

## Step 2 — Metaphor Territories

Rather than thesaurus-surfing "invoice/tax/check," candidates were generated from **five physical worlds**:

1. **Assaying & Touchstones (Testing before stamping)** — goldsmith's stone (*kasauti*), assay mark, test-line.
2. **Traditional Indian Ledger & Counter Objects** — cashbook (*rokad*), red cotton binding cord (*dori*), wooden writing slate (*takhti*), ledger leaf (*panna*), woodblock stamp (*thappa*), seal (*mohar*), slip (*parcha*).
3. **Scales & Exact Measure** — balance (*tarazu*), brass unit (*tola*), plumb line, level, gauge.
4. **Reconciliation & Matching** — pair (*jora*), joining/tally (*milan* / *tulan*), red-ink ledger margin (*hasiya*).
5. **Print & Bookcraft (Cross-lingual)** — right-hand ledger page (*recto*), rubric, folio, proof, rule-thread (*sutram*).

---

## Step 3 — Internal Candidate Pool (38 Candidates)

| Territory | Candidates |
| :--- | :--- |
| Touchstones / Testing | **Kasot**, Kasauti, **Parakh**, Janch, Jaanch, Praman, Sahi, Assay, Proofmark |
| Ledger & Counter | **Rokad**, **Parcha**, **Dori**, **Takhti**, **Panna**, **Thappa**, **Mohar**, Bahi, Chopda, Chitta, Kagaz, Lekha, Lekhak, Nibandh, Dastak |
| Scales & Measure | **Tulan**, **Tola**, Tarazu, Baat, Naap, Paimaan, Mapak, Sikka |
| Matching / Print | **Recto**, **Sutram**, Soot, Milan, Jora, Hasiya |

---

## Step 4 — Anti-Pattern & AI-Slop Filter

Eliminated **before** availability checking:
- `Bahi*`, `Khata*`, `Hisab*`, `Muneem*`, `Tally*`, `Vyapar*` — crowded category words / incumbent trademark proximity.
- `PaisaBench`, `BillBench`, `GSTKit`, `MSMEHub`, `SahiCheck` — compound keyword-stitching clichés.
- `Kasauti`, `Dastavez`, `Sankalan`, `Shuddhi`, `Chaukas` — spelling drift in Romanized Hindi (`kasauti`/`kasoti`) or too long for a CLI/voice note.
- `Baat` — collides with English pronunciation/meaning ambiguity.
- `Janch` / `Jaanch` — double-vowel spelling ambiguity (`a` vs `aa`).
- `Lekha` / `Lekhak` — overly generic across Indian government/edtech/SaaS.
- `Satyam`, `Niti`, `Riti` — abstract/overused corporate/religious tones, weak physical metaphor.

---

## Step 5 — Web Collision & Availability Check

> **Note (GRAVITAS Invariant #6):** Checked via public web search on **2026-12-31**. Live `whois`, `npm view`, and `gh repo view` **could not be executed** in this planning environment and MUST be run manually before purchasing a domain or publishing packages (commands at the bottom of this file).

### Eliminated by Real Collisions Found in Search

| Candidate | Collision Found | Verdict |
| :--- | :--- | :--- |
| `Rokad` | `EZY Rokad` & `RokadBook` (commercial Indian cashbook/GST billing apps) | **Rejected** |
| `Parakh` | `parakh.biz` (Indian GSTIN due-diligence/credit compliance platform!) | **Rejected** |
| `Parcha` | `parcha.shop` (Indian offline-first retail POS & billing app) | **Rejected** |
| `Mohar` | `moharbill.com` (Indian GST billing & e-invoice app) | **Rejected** |
| `Tulan` | `tulan.in` (Tally mobile/bank-statement reconciliation utility!) | **Rejected** |
| `Sutra` / `Sutram` | `smitroy4/GST-Sutra` (GitHub GST RAG chatbot) & legacy `sutra` npm pkg | **Rejected** |
| `Praman` | `mobilepraman.com`, `packpraman.com`, `pramandigital.com` | **Rejected** |
| `Chitta` | Heavily associated with Tamil Nadu land revenue records (`Patta-Chitta`) | **Rejected** |
| `Recto` | `@2018kguo/recto` (Rust/WASM PDF engine on npm!) + `harshitnub077/Recto` | **Rejected** |

### Clean / Low-Collision Finalists

| Finalist | Web / GST / Dev Search Findings (2026-12-31) |
| :--- | :--- |
| **Kasot** | **No major GitHub, npm, or Indian GST/fintech collisions.** Only unrelated hits: Kasot village (Deeg, Rajasthan) and Kasot Press/Power (Nigeria). |
| **Dori** | Zero Indian GST/accounting collisions. **Non-GST tech collisions exist:** legacy `dori` npm package (AntV/G6), `sisyphuslabs/dori-superagent`, `firstdorsal/dori` (Rust file browser). |
| **Takhti** | Zero Indian GST/accounting software collisions; minor historical VAT item mentions and small school/admin web apps. |
| **Thappa** | Zero Indian GST software collisions; commonly means physical rubber stamp / block print on IndiaMART. |

---

## Step 6 — Weighted Evaluation Rubric (1–5 Scale)

| Criterion (Weight) | **Kasot** | **Dori** | **Takhti** | **Thappa** |
| :--- | :---: | :---: | :---: | :---: |
| Metaphor fit — pre-flight verification & GST desk (25%) | **5** | 4 | 4 | 3 |
| Memorability & distinctiveness (20%) | **5** | 4 | 4 | 4 |
| Spellability & voice-note clarity pan-India (20%) | **5** | 5 | 3 | 4 |
| Collision cleanliness (GST + GitHub + npm) (20%) | **5** | 3 | 4 | 4 |
| Visual/brand extensibility & calm tone (15%) | **5** | 5 | 4 | 3 |
| **Weighted Score (/ 5.00)** | **5.00** | **4.15** | **3.80** | **3.65** |

---

## Step 7 — Final Decision & Runner-Ups

### Selected: **Takhti** (`TAKH-ti` · `/ˈt̪əkʰt̪iː/`)
- **Origin story:** The traditional wooden writing slate used across India — work happens right in front of you, stays on your desk, and wipes clean when you're done. That matches a zero-upload, browser-local, RAM-only GST workbench naturally.
- **Additional collision check (2026-12-31):** Zero Indian GST/accounting collisions and no mainstream `takhti` npm package. Minor unrelated dev hits exist: `yahyakamran/takhti` (JS board app), `lowkey-studio` Urdu worksheet generator (`takhti.appin60.com`), and `CodeTakhti` (`codetakhti.vercel.app`).
- **Honest trade-offs:**
  - Slight Romanized spelling drift in voice notes/search (`takhti` vs `takti`).
  - Handle/domain registration must be verified manually before publishing (`whois`, `npm view`, `gh repo view`).
- **Visual mark:** Matte basalt/slate tablet square (`#14191F`) with a subtle chalk/brass ruled edge (`#D4A942`) — sharp at 16px favicon size.
- **Tagline options:**
  - *"Your local slate for Indian GST & MSME files. Zero uploads."*
  - *"Check, reconcile, and wipe clean — 100% in your browser."*

### Runner-Ups (Retained as Backups)
1. **Kasot** (`5.00/5.00` rubric score) — coined from *kasauti* (goldsmith's touchstone). Cleanest collision profile and sharpest English spellability; keep as backup if `takhti` domains/handles are taken.
2. **Dori** — Warmest visual identity (the vermilion cotton cord tying a *bahi-khata* ledger). Caveat: `dori` is already taken on npm and used by active dev repos.
3. **Thappa** — Energetic, physical wooden-stamp charm. Caveat: leans slightly toward "invoice stamping/printing" and sounds slightly less buttoned-up for CAs.

---

## Required Manual Availability Checks (Phase 0 Gate)

Run these commands yourself before registering domains or publishing packages:

```bash
# Domains (also verify directly at registrar — whois varies by TLD)
whois takhti.in
whois takhti.dev
whois takhti.org
whois takhti.app

# npm package & scope
npm view takhti
npm view @takhti/core

# GitHub org/repo
gh repo view takhti/takhti
gh api users/takhti
```
