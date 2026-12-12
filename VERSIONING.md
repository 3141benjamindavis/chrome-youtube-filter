# Versioning workflow

- main is the moving pointer to the latest user-confirmed major version. Keep it as the repository default branch.
- Each major version has its own permanent, numbered branch: 1.0.0, 1.1.0, 1.2.0, and so on. The current 1.0.0 branch preserves the approved baseline.
- For a major update, prepare and record the exact numbered branch first. The user must test it and personally confirm its version number before main moves to that commit.
- After confirmation, fast-forward main to the confirmed major branch. Keep all numbered version branches so prior versions remain easy to find and restore.
- Minor patches use exact numbered branches such as 1.0.1, 1.0.2, 1.0.3. Keep them separate from main until the user tests and approves their promotion.
- Before each code change, save a dated local recovery snapshot. Never overwrite an existing snapshot.
- Record every update and its effect in CHANGELOG.md and a version note on GitHub. Keep local recovery copies as well.
- Preserve the baseline and every numbered version. Use the latest working patch as the edit base, and restore a saved version if a change regresses behavior.
- Never force-push, rewrite, or delete a published version branch. Only move main after the user's personal confirmation.
