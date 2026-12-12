# ChromeYoutubeFilter 1.0.0

This is the user-tested and approved baseline. The local recovery snapshot was called v1.0; this GitHub repository preserves it on the permanent 1.0.0 branch. This is the repository default branch. The main branch currently matches this baseline; after you confirm a later major, main will move to it and become the default.

Audio decisions use YouTube timed caption segments directly with short playback-rate-aware lookahead. Black caption masking, video-change handling, and ad-unmute handling are retained.

The dated local recovery snapshot remains preserved separately. See `VERSIONING.md` for the branch and recovery workflow.
