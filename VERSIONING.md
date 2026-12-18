# Versioning workflow

- main is the default branch and mirrors the latest user-approved major version. It currently mirrors major version 1.1.0; the README identifies the numbered branch it copies.
- Keep a permanent numbered branch for each major version, such as 1.0.0, 1.1.0, and 1.2.0. Never rewrite or delete a published numbered version branch.
- Prepare a future major on its numbered branch first. Move main to that version only after the user has tested and approved it; update the README to name the major main mirrors.
- Minor patch versions use separate numbered branches such as 1.0.1 through 1.0.6 and 1.1.1. Version 1.1.2 is the current untested update; minor versions do not move main.
- After a candidate is approved and saved as a numbered version branch, verify its commits are contained in that numbered branch, then delete the integrated candidate branch locally and from GitHub. Keep candidates that have not been integrated.
- Before each code change, save a dated local recovery snapshot. Never overwrite an existing snapshot.
- Record every update and its effect in CHANGELOG.md and a version note on GitHub. Keep local recovery copies as well.
- Use the latest working patch as the edit base, and restore a saved version if a change regresses behavior.
- Never force-push or rewrite a published version branch.
