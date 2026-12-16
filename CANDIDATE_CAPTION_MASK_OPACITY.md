# Caption mask opacity candidate

Based on version 1.1.1. This candidate makes blocked caption masks follow the user's YouTube caption background opacity. It reads YouTube's saved caption display setting first, then the rendered caption background style, and only uses the player API as a fallback. The API can report its default opacity while YouTube is applying a saved preference.

The blocked text is replaced in the caption DOM immediately, so the original word is never left underneath. If YouTube has not exposed the chosen opacity yet, the mask background stays transparent instead of flashing opaque black. Once the saved preference or rendered style is available, the mask adopts that opacity. The observer also watches caption style changes so later updates are applied.

Audio muting, caption matching, and ad handling are unchanged. This candidate has not yet been playback-tested by the user. Keep 1.1.0, 1.1.1, and main unchanged until the user tests and approves it.
