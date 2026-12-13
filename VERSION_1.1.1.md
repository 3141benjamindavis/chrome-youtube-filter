# ChromeYoutubeFilter v1.1.1

Saved: 2026-12-12

This patch adds boundary-limited matches for common expressions that captions may join into one token or punctuate inconsistently. It avoids general fuzzy matching to limit accidental matches in ordinary words. Audio timing, ad handling, and caption masking are unchanged.

Status: User tried briefly; promising, but the specific missed example was not confirmed. This branch is not the main branch.

Recovery baseline: branch 1.1.0.