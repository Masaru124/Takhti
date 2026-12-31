# NON_GOALS.md — Permanent Non-Goals & Scope Boundary

> **Core Product Identity:** Takhti is a **finished, zero-upload, browser-local, MIT-licensed file workbench** — **NOT** an unfinished SaaS waiting for APIs.
> Features below are **permanently out of scope** for core Takhti (not "pending").

---

## 1. Permanently Removed (Won't Build in Takhti)

| Feature | Why Permanently Out of Scope | What Takhti Provides Instead |
| :--- | :--- | :--- |
| **WhatsApp Business API bulk auto-send & chat order reading** | Turns an MIT local utility into a Meta-regulated messaging SaaS with business verification, per-template fees, and ban risk. | `T08` local A4 PDF ZIP + 1-click `wa.me` share links |
| **Handwritten bill photo / receipt OCR** | In-browser OCR fails badly on messy Indian slips and mixed tax rates — silent misreads destroy deterministic trust. | Clean Excel/CSV intake + `T10` Column Normalizer |
| **Account Aggregator / live bank auto-feed & gateway auto-settlement** | Requires regulated FIU/TSP onboarding, consent servers, and KYC — wrong architecture for an open-source zero-upload tool. | `T12` local HDFC/ICICI/SBI/Axis CSV/XLSX audit with reversal & TDS checks |
| **Live e-invoice IRN & QR minting** | Already free/built into NIC portal, Tally, Zoho, and ERPNext; duplicating adds server/security liability for zero differentiation. | `T02` checks whether IRN is indicated for `AATO > ₹5 Cr` (`TKT-INV-008`) |
| **Live Udyam Micro/Small verification API** | Heavy backend/third-party dependency for a single vendor column. | `T06` reads Udyam class column + flags `CHECK_UDYAM` when blank |
| **Bundled static GST tax rates (`T03`)** | Rates depend on sub-descriptions/conditions and changed in Sept 2025; static rate tables risk misleading filers. | `T03` bundles 22,470 CBIC-derived HSN/SAC *descriptions* + direct `cbic-gst.gov.in` rate finder link |
| **User accounts, cloud DB, analytics, or AI/LLM tax advice** | Violates zero-upload privacy, strict CSP (`connect-src 'self'`), and deterministic rule invariants. | Pure local RAM + optional opt-in seller profile / portable `.json` pending snapshot |

---

## 2. Optional Companion Repos Only *(Outside Core Takhti)*

These two integrations may **only** ever be explored as **separate, opt-in BYO-key companion tools** if strong real-world demand appears after launch — never added to core Takhti's `apps/web` bundle:

1. **Live Active/Cancelled GSTIN Status Check** (BYO-key GSP CLI/proxy helper complementing `T01`)
2. **GSTR-2B / IMS Portal Sync** (separate GSP-authenticated companion complementing `T05`)
