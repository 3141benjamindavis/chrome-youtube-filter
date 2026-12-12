# Change log

## Repository branch layout

Date: 2026-12-12

- Renamed the former main baseline to the permanent 1.0.0 branch.
- 1.0.0 is the default branch now; main currently points to the same baseline but is not the default.
- Future major candidates will use branches such as 1.1.0 and 1.2.0; after the user tests and personally confirms one, main moves to it and becomes the default.
- The existing minor branches remain separate for testing.


## 1.0.0 — User-approved baseline

Date: 2026-12-11  
Status: Tested by the user and approved as the recovery baseline. The local project referred to this as v1.0.

- Uses YouTube timed caption segments directly for word-level audio decisions, with short playback-rate-aware lookahead.
- Keeps black caption masking, video-change handling, and ad-unmute handling.
- This version is the `1.0.0` branch. Minor patches remain on separate branches until tested.
