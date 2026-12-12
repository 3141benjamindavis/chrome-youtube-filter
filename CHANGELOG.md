# Change log

## Repository branch layout

Date: 2026-12-12

- Renamed the former main baseline to the permanent 1.0.0 branch.
- main remains the default, moving pointer for the latest user-confirmed major version.
- Future major candidates will use branches such as 1.1.0 and 1.2.0; main moves only after the user tests and personally confirms that version.
- The existing minor branches remain separate for testing.


## 1.0.0 — User-approved baseline

Date: 2026-12-11  
Status: Tested by the user and approved as the recovery baseline. The local project referred to this as v1.0.

- Uses YouTube timed caption segments directly for word-level audio decisions, with short playback-rate-aware lookahead.
- Keeps black caption masking, video-change handling, and ad-unmute handling.
- This version is the `1.0.0` branch. Minor patches remain on separate branches until tested.
