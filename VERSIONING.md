# Versioning workflow

- The repository default branch is currently 1.0.0, the user-tested baseline.
- Keep a permanent branch for each major version: 1.0.0, 1.1.0, 1.2.0, and so on. The numbered branch preserves that exact release.
- main is the moving pointer for the latest user-confirmed major. It currently matches 1.0.0 but is not the default branch.
- Prepare each future major on its numbered branch first, such as 1.1.0. The user must test it and personally confirm the version before main moves to that commit and becomes the repository default.
- Keep the previous default version until the user confirms the new major. Preserve all numbered branches so prior versions remain easy to find and restore.
- Minor patches use exact numbered branches such as 1.0.1, 1.0.2, and 1.0.3. Keep them separate from main until the user tests and approves promotion.
- After a candidate is approved and saved as a numbered version branch, verify its commits are contained in that numbered branch, then delete the integrated candidate branch locally and from GitHub. Keep candidates that have not been integrated.
- Before each code change, save a dated local recovery snapshot. Never overwrite an existing snapshot.
- Record every update and its effect in CHANGELOG.md and a version note on GitHub. Keep local recovery copies as well.
- Use the latest working patch as the edit base, and restore a saved version if a change regresses behavior.
- Never force-push, rewrite, or delete a published version branch. Only move main after the user's personal confirmation.
