# Third-Party Data Notice — HSN / SAC Dataset

- **File:** `hsn-sac.json`
- **Records:** 22,470 unique Indian GST classification codes (21,789 HSN for goods + 681 SAC Chapter 99 for services; 3 empty/duplicate/non-numeric rows dropped)
- **Upstream Repository:** `vikasrami/India-HSN-SAC-Master` (`https://github.com/vikasrami/India-HSN-SAC-Master`)
- **Upstream License:** MIT License
- **Upstream Snapshot:** May 2026 (CBIC-derived classification descriptions)
- **Modifications by Takhti:**
  1. Converted to compact `[code, description, "H" | "S"]` tuple array to minimize offline download size.
  2. **Intentionally removed `gstRate` values** because GST Council rate revisions (including September 2025 changes) and sub-heading conditions mean static rates can mislead filers. Always confirm current GST rates on `https://cbic-gst.gov.in/gst-goods-services-rates.html`.
