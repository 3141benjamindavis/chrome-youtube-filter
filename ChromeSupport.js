import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

export class ChromeSupport {
    constructor() {
        this.transport = new StdioClientTransport({
            command: "cmd.exe",
            args: ["/d", "/s", "/c", "npx chrome-devtools-mcp --autoConnect"]
        });
        
        this.client = new Client({
            name: "youtube-caption-monitor",
            version: "1.0.0"
        });
    }

    async Connect() {
        try {
            await this.client.connect(this.transport);
            console.log("Browser Connected")

        } catch (error) {
            console.error("Error:", error);
        }
    }

    async TurnOnProfanityFilter(pageId) {
        await this.ExecuteCommand(pageId, async () => {
            console.log("[ChromeYoutubeFilter] Timed-capture build 4");
            const videoIdFromUrl = value => {
                try {
                    const url = new URL(value, location.href);
                    return url.searchParams.get("v") ??
                        url.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ?? null;
                } catch {
                    return null;
                }
            };
            const getCurrentVideoId = () => {
                const player = document.getElementById("movie_player");
                return videoIdFromUrl(location.href) ??
                    player?.getVideoData?.()?.video_id ??
                    player?.getPlayerResponse?.()?.videoDetails?.videoId ??
                    null;
            };

            function installCaptionCapture() {
                if (window.__cyfCaptionCaptureInstalled) return;

                const isCaptionUrl = url => String(url ?? "").includes("/api/timedtext");
                const save = (body, requestUrl) => {
                    try {
                        const parsed = JSON.parse(body);
                        if (parsed?.events?.length) {
                            window.__cyfCaptionEvents = parsed.events;
                            window.__cyfCaptionRequestUrl = String(requestUrl ?? "");
                            window.__cyfCaptionVideoId = videoIdFromUrl(requestUrl);
                            return;
                        }
                    } catch {}

                    const nodes = [...String(body).matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)];
                    if (!nodes.length) return;
                    window.__cyfCaptionEvents = nodes.map(([, attributes, value]) => {
                        const attribute = name => attributes.match(new RegExp(name + '=\\"([^\\"]*)\\"'))?.[1] ?? "0";
                        return {
                            tStartMs: Number(attribute("start")) * 1000,
                            dDurationMs: Number(attribute("dur")) * 1000,
                            segs: [{ utf8: value
                                .replace(/&amp;/g, "&")
                                .replace(/&lt;/g, "<")
                                .replace(/&gt;/g, ">")
                                .replace(/&quot;/g, '\"')
                                .replace(/&#39;/g, "'") }]
                        };
                    });
                    window.__cyfCaptionRequestUrl = String(requestUrl ?? "");
                    window.__cyfCaptionVideoId = videoIdFromUrl(requestUrl);
                };

                const originalOpen = XMLHttpRequest.prototype.open;
                const originalSend = XMLHttpRequest.prototype.send;
                XMLHttpRequest.prototype.open = function(method, url, ...args) {
                    this.__cyfCaptionRequest = isCaptionUrl(url);
                    this.__cyfCaptionRequestUrl = String(url ?? "");
                    return originalOpen.call(this, method, url, ...args);
                };
                XMLHttpRequest.prototype.send = function(...args) {
                    if (this.__cyfCaptionRequest) {
                        this.addEventListener("load", () =>
                            save(this.responseText, this.__cyfCaptionRequestUrl), { once: true });
                    }
                    return originalSend.apply(this, args);
                };

                const originalFetch = window.fetch;
                window.fetch = async function(...args) {
                    const response = await originalFetch.apply(this, args);
                    const requestUrl = args[0]?.url ?? args[0];
                    if (isCaptionUrl(requestUrl)) {
                        response.clone().text().then(body => save(body, requestUrl)).catch(() => {});
                    }
                    return response;
                };
                window.__cyfCaptionCaptureInstalled = true;
            }
            installCaptionCapture();

            async function getYouTubeCaptions() {
                const player = document.getElementById("movie_player");
                const currentVideoId = getCurrentVideoId();
                const capturedForThisVideo = () => {
                    const requestUrl = window.__cyfCaptionRequestUrl;
                    const capturedVideoId = window.__cyfCaptionVideoId ?? videoIdFromUrl(requestUrl);
                    return window.__cyfCaptionEvents?.length &&
                        (!currentVideoId || capturedVideoId === currentVideoId);
                };
                const capturedRecord = capturedForThisVideo()
                    ? { events: window.__cyfCaptionEvents, requestUrl: window.__cyfCaptionRequestUrl }
                    : await new Promise(resolve => {
                        const started = Date.now();
                        const check = () => {
                            if (capturedForThisVideo()) {
                                return resolve({
                                    events: window.__cyfCaptionEvents,
                                    requestUrl: window.__cyfCaptionRequestUrl
                                });
                            }
                            if (Date.now() - started > 2500) return resolve(null);
                            setTimeout(check, 100);
                        };
                        check();
                    });
                const captured = capturedRecord?.events ?? null;
                const capturedRequestUrl = capturedRecord?.requestUrl ?? null;
                const capturedVideoId = capturedRecord
                    ? (window.__cyfCaptionVideoId ?? videoIdFromUrl(capturedRequestUrl))
                    : null;
                if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;

                const hasWordTiming = events => events?.some(event => {
                    const offsets = (event.segs ?? [])
                        .map(segment => segment.tOffsetMs)
                        .filter(Number.isFinite);
                    return new Set(offsets).size > 1;
                });
                const blockedWindowCount = events => organizeCaptions(events ?? [])
                    .filter(caption => findProfanityMatches(caption.text).length > 0).length;
                const timingSummary = events => ({
                    events: events?.length ?? 0,
                    blockedWindows: blockedWindowCount(events),
                    wordTimedEvents: (events ?? []).filter(event => {
                        const offsets = (event.segs ?? [])
                            .map(segment => segment.tOffsetMs)
                            .filter(Number.isFinite);
                        return new Set(offsets).size > 1;
                    }).length,
                    offsetSegments: (events ?? []).reduce((count, event) =>
                        count + (event.segs ?? []).filter(segment =>
                            Number.isFinite(segment.tOffsetMs)
                        ).length, 0)
                });
                const reportCaptionTimingFallback = (source, events) => {
                    const reportKey = currentVideoId ?? location.href;
                    if (window.__cyfWordTimingFallbackReportedFor === reportKey) return;
                    window.__cyfWordTimingFallbackReportedFor = reportKey;
                    const summary = timingSummary(events);
                    console.info("[ChromeYoutubeFilter] Word-level timing unavailable; using caption-level timing.", {
                        videoId: currentVideoId,
                        source,
                        events: summary.events,
                        blockedWindows: summary.blockedWindows,
                        wordTimedEvents: summary.wordTimedEvents,
                        offsetSegments: summary.offsetSegments
                    });
                };

                // ASR caption tracks carry word offsets. Use one only when it
                // also recognizes blocked text; otherwise keep the stream the
                // caption masker is actually matching.
                if (captured?.length && hasWordTiming(captured) && blockedWindowCount(captured)) {
                    return captured;
                }

                const response = player?.getPlayerResponse?.();
                const tracks = response?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
                const englishTracks = tracks.filter(item => item.languageCode?.startsWith("en"));
                const asrTrack = englishTracks.find(item => item.kind === "asr");
                const wordTimedUrls = [
                    capturedRequestUrl,
                    asrTrack?.baseUrl
                ].filter((url, index, all) => url && all.indexOf(url) === index);
                let emptyWordTimedResponse = false;
                for (const sourceUrl of wordTimedUrls) {
                    if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;
                    try {
                        const timedUrl = new URL(sourceUrl);
                        timedUrl.searchParams.set("fmt", "json3");
                        const timedResponse = await fetch(timedUrl.href, { credentials: "include" });
                        if (!timedResponse.ok) continue;

                        const timedBody = await timedResponse.text();
                        if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;
                        if (!timedBody.trim()) {
                            emptyWordTimedResponse = true;
                            continue;
                        }

                        const timedData = JSON.parse(timedBody);
                        if (timedData?.events?.length && hasWordTiming(timedData.events) &&
                            blockedWindowCount(timedData.events)) {
                            return timedData.events;
                        }
                    } catch (error) {
                        console.warn("[ChromeYoutubeFilter] Word-timed captions unavailable:", error.message);
                    }
                }

                // A direct request to captionTracks[].baseUrl may be empty.
                // Ask the YouTube player to load its ASR track so its own
                // authenticated timed-text request can provide word offsets.
                if (asrTrack?.baseUrl && typeof player?.setOption === "function") {
                    let previousTrack = null;
                    let restoreTrack = null;
                    try {
                        previousTrack = player.getOption?.("captions", "track") ?? null;
                        const playerTracklist = player.getOption?.("captions", "tracklist") ?? [];
                        const playerAsrTrack = playerTracklist.find(item =>
                            item.kind === "asr" && item.languageCode === asrTrack.languageCode
                        );
                        const manualTrack = tracks.find(item =>
                            item.languageCode === asrTrack.languageCode && item.kind !== "asr"
                        );
                        restoreTrack = previousTrack ?? manualTrack ?? null;

                        window.__cyfCaptionEvents = null;
                        window.__cyfCaptionRequestUrl = null;
                        window.__cyfCaptionVideoId = null;
                        player.loadModule?.("captions");
                        player.setOption("captions", "track", playerAsrTrack ?? asrTrack);

                        const playerEvents = await new Promise(resolve => {
                            const started = Date.now();
                            const check = () => {
                                if (currentVideoId && getCurrentVideoId() !== currentVideoId) {
                                    return resolve(null);
                                }
                                if (capturedForThisVideo()) {
                                    return resolve(window.__cyfCaptionEvents);
                                }
                                if (Date.now() - started > 5000) return resolve(null);
                                setTimeout(check, 100);
                            };
                            check();
                        });
                        const playerRequestUrl = capturedForThisVideo()
                            ? window.__cyfCaptionRequestUrl
                            : null;
                        if (playerEvents?.length && hasWordTiming(playerEvents) &&
                            blockedWindowCount(playerEvents)) {
                            return playerEvents;
                        }

                        if (playerRequestUrl) {
                            const timedUrl = new URL(playerRequestUrl, location.href);
                            timedUrl.searchParams.set("fmt", "json3");
                            const timedResponse = await fetch(timedUrl.href, { credentials: "include" });
                            const timedBody = timedResponse.ok ? await timedResponse.text() : "";
                            if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;
                            if (timedBody.trim()) {
                                const timedData = JSON.parse(timedBody);
                                if (timedData?.events?.length && hasWordTiming(timedData.events) &&
                                    blockedWindowCount(timedData.events)) {
                                    return timedData.events;
                                }
                            }
                        }
                    } catch (error) {
                        console.warn("[ChromeYoutubeFilter] Player ASR track unavailable:", error.message);
                    } finally {
                        const stillSameVideo = !currentVideoId || getCurrentVideoId() === currentVideoId;
                        if (restoreTrack && stillSameVideo) {
                            try {
                                player.setOption("captions", "track", restoreTrack);
                            } catch {}
                        }
                        if (stillSameVideo) {
                            window.__cyfCaptionEvents = captured;
                            window.__cyfCaptionRequestUrl = capturedRequestUrl;
                            window.__cyfCaptionVideoId = capturedVideoId;
                        }
                    }
                }

                if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;

                if (captured?.length && blockedWindowCount(captured)) {
                    if (emptyWordTimedResponse && !hasWordTiming(captured)) {
                        reportCaptionTimingFallback("captured captions", captured);
                    }
                    return captured;
                }

                const track = asrTrack ?? englishTracks[0] ?? tracks[0];

                if (!track?.baseUrl) {
                    throw new Error("No YouTube caption track is available for this video.");
                }

                const url = new URL(track.baseUrl);
                url.searchParams.set("fmt", "json3");
                let result = await fetch(url.href, { credentials: "include" });
                if (!result.ok) throw new Error(`Caption request failed: HTTP ${result.status}`);

                let body = await result.text();
                if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;
                if (!body.trim()) {
                    result = await fetch(track.baseUrl, { credentials: "include" });
                    body = await result.text();
                    if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;
                }

                try {
                    const data = JSON.parse(body);
                    if (data?.events?.length) {
                        if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;
                        if (emptyWordTimedResponse && !hasWordTiming(data.events) &&
                            blockedWindowCount(data.events)) {
                            reportCaptionTimingFallback("caption track", data.events);
                        }
                        return data.events;
                    }
                } catch {
                    // Some YouTube caption tracks return XML instead of JSON.
                }

                // Avoid DOMParser: YouTube's Trusted Types policy can block it
                // when the page is controlled by an external debugger.
                const decodeXml = value => value
                    .replace(/&amp;/g, "&")
                    .replace(/&lt;/g, "<")
                    .replace(/&gt;/g, ">")
                    .replace(/&quot;/g, '"')
                    .replace(/&#39;/g, "'")
                    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
                const textNodes = [...body.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)];
                if (!textNodes.length) throw new Error("Caption response contained no timed text.");

                const events = textNodes.map(([, attributes, value]) => {
                    const getAttribute = name => attributes.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? "0";
                    return {
                        tStartMs: Number(getAttribute("start")) * 1000,
                        dDurationMs: Number(getAttribute("dur")) * 1000,
                        segs: [{ utf8: decodeXml(value) }]
                    };
                });
                if (currentVideoId && getCurrentVideoId() !== currentVideoId) return null;
                if (emptyWordTimedResponse && blockedWindowCount(events)) {
                    reportCaptionTimingFallback("caption track", events);
                }
                return events;
            }

            function organizeCaptions(events) {
                // Cleans up the captions object to be more usable
                return events.flatMap(event => {
                    if (!event.segs) return [];

                    let characterOffset = 0;
                    const segments = event.segs
                    .filter(segment =>
                            typeof segment.utf8 === "string" &&
                            segment.utf8 !== "\n"
                        )
                    .map(segment => {
                        const text = segment.utf8;
                        const organizedSegment = {
                            text,
                            timeMs: event.tStartMs + (segment.tOffsetMs ?? 0),
                            hasTimeOffset: Number.isFinite(segment.tOffsetMs),
                            endMs: null,
                            charStart: characterOffset,
                            charEnd: characterOffset + text.length
                        };
                        characterOffset += text.length;
                        return organizedSegment;
                    });

                    segments.forEach((segment, index) => {
                        const nextSegment = segments[index + 1];
                        const eventEndMs = event.tStartMs + (event.dDurationMs ?? 0);
                        segment.endMs = nextSegment?.timeMs > segment.timeMs
                            ? nextSegment.timeMs
                            : Math.max(segment.timeMs, eventEndMs);
                    });

                    const text = segments.map(segment => segment.text).join("");

                    if (!text.trim()) return [];

                    return [{
                        startMs: event.tStartMs,
                        durationMs: event.dDurationMs,
                        text,
                        segments
                    }];
                });
            }

            function stringToRegex(string, extreme=true) {
                // Easy function to call to make profane word covered by slight alterations of the word
                if (extreme) {
                    const pattern = [...string]
                    .map(char => `${RegExp.escape(char)}+`)
                    .join("[\\W_]*");

                    return new RegExp(`\\b${pattern}\\b`, "i");
                }

                return new RegExp(RegExp.escape(string), "i");
            }

            function containsProfanity(text) {
                return findProfanityMatch(text) !== null;
            }

            function maskCaptionText(text) {
                const matches = findProfanityMatches(text);
                if (!matches.length) return text;

                let masked = "";
                let cursor = 0;
                for (const match of matches) {
                    masked += text.slice(cursor, match.index);
                    masked += "█".repeat(Math.max(3, match.length));
                    cursor = match.index + match.length;
                }
                return masked + text.slice(cursor);
            }

            function renderMaskedCaption(segment, originalText) {
                const matches = findProfanityMatches(originalText);
                if (!matches.length) {
                    segment.textContent = originalText;
                    return originalText;
                }

                const fragment = document.createDocumentFragment();
                let cursor = 0;
                for (const match of matches) {
                    if (match.index > cursor) {
                        fragment.append(document.createTextNode(originalText.slice(cursor, match.index)));
                    }

                    const mask = document.createElement("span");
                    mask.textContent = "\u00a0".repeat(Math.max(3, match.length));
                    // The matched text is removed. Keep the span transparent
                    // so YouTube's native caption background supplies the
                    // selected color and opacity without a second overlay.
                    mask.style.backgroundColor = "transparent";
                    mask.style.color = "transparent";
                    mask.style.textShadow = "none";
                    mask.setAttribute("aria-hidden", "true");
                    fragment.append(mask);
                    cursor = match.index + match.length;
                }
                if (cursor < originalText.length) {
                    fragment.append(document.createTextNode(originalText.slice(cursor)));
                }

                segment.replaceChildren(fragment);
                return segment.textContent ?? "";
            }

            function maskVisibleCaptions() {
                const segments = document.querySelectorAll(".ytp-caption-segment");
                for (const segment of segments) {
                    const currentText = segment.textContent ?? "";
                    const previousMaskedText = segment.dataset.cyfMaskedText;

                    // The observer also sees the DOM change caused by masking.
                    // Do not redraw a node that already contains our output.
                    if (previousMaskedText !== undefined && currentText === previousMaskedText) {
                        continue;
                    }

                    // YouTube frequently reuses caption nodes. Keep the original
                    // text separately so masking never compounds across updates.
                    if (segment.dataset.cyfOriginalText === undefined ||
                        currentText !== previousMaskedText) {
                        segment.dataset.cyfOriginalText = currentText;
                    }

                    const maskedText = renderMaskedCaption(segment, segment.dataset.cyfOriginalText);
                    segment.dataset.cyfMaskedText = maskedText;
                }
            }

            function ensureCaptionMaskObserver() {
                const player = document.getElementById("movie_player");
                if (player && (window.__cyfCaptionPlayerTarget !== player ||
                    window.__cyfCaptionPlayerObserverVersion !== "early-mask-v2")) {
                    window.__cyfCaptionPlayerObserver?.disconnect();
                    window.__cyfCaptionPlayerParentObserver?.disconnect();

                    const playerObserver = new MutationObserver(() => {
                        const activePlayer = document.getElementById("movie_player");
                        const activeRoot = document.querySelector(".ytp-caption-window-container") ??
                            document.querySelector(".ytp-caption-window");
                        if (activePlayer !== player ||
                            (activeRoot && activeRoot !== window.__cyfCaptionMaskRoot)) {
                            ensureCaptionMaskObserver();
                        }
                    });
                    playerObserver.observe(player, { childList: true, subtree: true });
                    window.__cyfCaptionPlayerObserver = playerObserver;
                    window.__cyfCaptionPlayerTarget = player;
                    window.__cyfCaptionPlayerObserverVersion = "early-mask-v2";

                    if (player.parentElement) {
                        const parentObserver = new MutationObserver(() => {
                            if (document.getElementById("movie_player") !== player) {
                                ensureCaptionMaskObserver();
                            }
                        });
                        parentObserver.observe(player.parentElement, { childList: true });
                        window.__cyfCaptionPlayerParentObserver = parentObserver;
                    }
                }

                const root = document.querySelector(".ytp-caption-window-container") ??
                    document.querySelector(".ytp-caption-window");
                if (!root) {
                    if (!window.__cyfCaptionRootObserver) {
                        const rootObserver = new MutationObserver(() => {
                            const captionRoot = document.querySelector(".ytp-caption-window-container") ??
                                document.querySelector(".ytp-caption-window");
                            if (!captionRoot) return;
                            rootObserver.disconnect();
                            window.__cyfCaptionRootObserver = null;
                            ensureCaptionMaskObserver();
                        });
                        rootObserver.observe(document.documentElement, { childList: true, subtree: true });
                        window.__cyfCaptionRootObserver = rootObserver;
                    }
                    return;
                }
                if (window.__cyfCaptionMaskRoot === root &&
                    window.__cyfCaptionObserver &&
                    window.__cyfCaptionObserverVersion === "early-mask-v2") return;

                window.__cyfCaptionObserver?.disconnect();
                const observer = new MutationObserver(() => maskVisibleCaptions());
                observer.observe(root, { childList: true, subtree: true, characterData: true });
                window.__cyfCaptionMaskRoot = root;
                window.__cyfCaptionObserver = observer;
                window.__cyfCaptionObserverVersion = "early-mask-v2";
                maskVisibleCaptions();
            }

            function findProfanityMatch(text) {
                const placeholder = text.match(/\[\s*[_*#-]+\s*\]|\[(?:bleep|censored)\]/i);
                if (placeholder) {
                    return { index: placeholder.index ?? 0, length: placeholder[0].length };
                }

                const focusedProfanity = [
                    /\bf+[\W_]*u+[\W_]*c+[\W_]*k+(?:[\W_]*(?:i+[\W_]*n+[\W_]*g+|e+d+|e+r+s?|e+r+y+|u+p+s?|w+i+t+s?|f+a+[\W_]*c+e+s?))?\b/i,
                    /\bf+[\W_]*[*#@]+[\W_]*k+/i,
                    /\bs+[\W_]*h+[\W_]*i+[\W_]*t+(?:[\W_]*(?:t+[\W_]*i+[\W_]*n+[\W_]*g+|t+[\W_]*y+|e+r+s?|h+[\W_]*e+[\W_]*a+[\W_]*d+s?|s+[\W_]*h+[\W_]*o+[\W_]*w+|f+[\W_]*a+[\W_]*c+[\W_]*e+d?|b+[\W_]*a+[\W_]*g+s?|s+[\W_]*t+[\W_]*o+[\W_]*r+[\W_]*m+))?\b/i,
                    /\bb+[\W_]*i+[\W_]*t+[\W_]*c+[\W_]*h+(?:[\W_]*(?:e+s?|y+|i+[\W_]*e+[\W_]*s+[\W_]*t+|i+[\W_]*n+[\W_]*g+|a+[\W_]*s+[\W_]*s+))?\b/i,
                    /\ba+[\W_]*s+[\W_]*s+\b/i,
                    /\ba+[\W_]*s+[\W_]*s+[\W_]*h+[\W_]*o+[\W_]*l+[\W_]*e+s?\b/i,
                    /\bd+[\W_]*i+[\W_]*c+[\W_]*k+(?:s+|[\W_]*h+[\W_]*e+[\W_]*a+[\W_]*d+s?|[\W_]*w+[\W_]*a+[\W_]*d+s?)?\b/i,
                    /\bp+[\W_]*i+[\W_]*s+[\W_]*s+(?:[\W_]*(?:e+d+|i+n+g+|e+r+s?|o+f+f+))?\b/i,
                    /\bb+[\W_]*a+[\W_]*s+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d+s?\b/i,
                    /\bs+[\W_]*l+[\W_]*u+[\W_]*t+(?:s+|[\W_]*t+[\W_]*y+|[\W_]*t+[\W_]*i+[\W_]*s+[\W_]*h+)?\b/i,
                    /\bw+[\W_]*h+[\W_]*o+[\W_]*r+[\W_]*e+s?\b/i,
                    /\bw+[\W_]*h+[\W_]*o+[\W_]*r+[\W_]*i+[\W_]*n+[\W_]*g+\b/i,
                    /\bc+[\W_]*u+[\W_]*n+[\W_]*t+s?\b/i,
                    /\bd+[\W_]*a+[\W_]*m+[\W_]*n+\b/i,
                    /\bm+[\W_]*f+\b/i,
                    /\bmother[\W_]*f+[\W_]*u+[\W_]*c+[\W_]*k+(?:[\W_]*(?:i+[\W_]*n+[\W_]*g+|e+d+|e+r+s?|u+p+s?|w+i+t+s?|f+a+[\W_]*c+e+s?))?\b/i,
                    /\bb+[\W_]*a+[\W_]*d+[\W_]*[\s_-]*a+[\W_]*s+[\W_]*s+\b/i,
                    /\bd+[\W_]*u+[\W_]*m+[\W_]*b+[\W_]*[\s_-]*a+[\W_]*s+[\W_]*s+\b/i,
                    /\ba+[\W_]*s+[\W_]*e+[\W_]*s+\b/i,
                    /\bs+[\W_]*h+[\W_]*i+[\W_]*t+[\W_]*t+[\W_]*y+\b/i,
                    /\b(?:damn(?:ed|it|nit)?|dammit)\b/i,
                    /\b(?:god|lord)\s*damn(?:ed|it|nit)?\b/i,
                    /\b(?:god|lord)\s*dammit\b/i,
                    /\bh+[\W_]*e+[\W_]*l+[\W_]*l+[\W_]*i+[\W_]*s+[\W_]*h+(?:[\W_]*l+[\W_]*y+)?\b/i,
                    /\bh+[\W_]*e+[\W_]*l+[\W_]*l+[\W_]*(?:h+[\W_]*o+[\W_]*l+[\W_]*e+|b+[\W_]*o+[\W_]*u+[\W_]*n+[\W_]*d+|b+[\W_]*e+[\W_]*n+[\W_]*t+)\b/i,
                    // Common crude body-part slang and inflections. Whole-word
                    // boundaries avoid matching these strings inside other words.
                    /\b(?:boobs?|boobies|tits?|titties|puss(?:y|ies)|cocks?|nuts?|dongs?|schlongs?|peckers?|pricks?|twats?|clits?|butt(?:s|hole|holes)?|taints?|wank(?:er|ers)?|buggers?|bollocks?|arses?|arseholes?|weiners?|wieners?|weenies?|wangs?|peens?|cooch(?:ie|ies)?|vajayjays?|nutsacks?|ballsacks?|ballbags?|scrotums?|dildos?)\b/i,
                    /\b(?:jackasses?|smartasses?|asswipes?|asshats?|assclowns?|douchebags?|dickheads?|dickwads?|cocksuckers?)\b/i,
                    // Captions often mask the middle of a blocked term.
                    /\bh[\s*#@!$%_-]{2,}(?=\s|$|[.,!?])/i,
                    /\bh+[\W_]*e+[\W_]*l+[\W_]*l+\b/i,
                    // Match these names as standalone words without requiring a phrase.
                    /\b(?:god|lord|jesus|christ)\b/i,
                    /\[\s*[_*#-]{1,}\s*\]/i,
                    /\[(?:bleep|censored)\]/i
                    ,/\bb+[\W_]*u+[\W_]*l+[\W_]*l+[\W_]*s+[\W_]*h+[\W_]*i+[\W_]*t+(?:[\W_]*(?:t+[\W_]*e+[\W_]*r+s?|t+[\W_]*y+))?\b/i,
                    /\bn+[\W_]*i+[\W_]*g+[\W_]*g+[\W_]*e+[\W_]*r+s?\b/i,
                    /\bf+[\W_]*a+[\W_]*g+s?\b/i,
                    /\br+[\W_]*e+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d+s?\b/i,
                    /\bc+[\W_]*h+[\W_]*i+[\W_]*n+[\W_]*k+s?\b/i,
                    /\bk+[\W_]*i+[\W_]*k+[\W_]*e+s?\b/i,
                    /\bs+[\W_]*p+[\W_]*i+[\W_]*c+s?\b/i,
                    /\bt+[\W_]*r+[\W_]*a+[\W_]*n+[\W_]*n+[\W_]*y\b/i,
                    /\bd+[\W_]*y+[\W_]*k+[\W_]*e+s?\b/i,
                    /\bg+[\W_]*o+[\W_]*o+[\W_]*k+s?\b/i,
                    /\bc+[\W_]*o+[\W_]*o+[\W_]*n+s?\b/i,
                    /\bn+[\W_]*i+[\W_]*g+[\W_]*g+[\W_]*a+s?\b/i,
                    /\bf+[\W_]*a+[\W_]*g+[\W_]*g+[\W_]*o+[\W_]*t+s?\b/i,
                    /\br+[\W_]*e+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d+(?:[\W_]*(?:e+d+|i+n+g+|s+))?\b/i,
                    /\bc+[\W_]*h+[\W_]*i+[\W_]*n+[\W_]*g+[\W_]*(?:c+[\W_]*h+[\W_]*o+[\W_]*n+[\W_]*g+)\b/i
                ];
                // ASR sometimes joins these known expressions into one token.
                // Keep these as exact, boundary-limited forms instead of fuzzy matching arbitrary words.
                const joinedProfanity = [
                    /\bg+[\W_]*(?:o+[\W_]*)?d+[\W_]*d+[\W_]*a+[\W_]*m+(?:[\W_]*n+(?:[\W_]*(?:e+[\W_]*d+|i+[\W_]*t+|i+[\W_]*n+[\W_]*i+[\W_]*t+))?|[\W_]*m+[\W_]*i+[\W_]*t+)\b/i,
                    /\bs+[\W_]*o+[\W_]*n+[\W_]*o+[\W_]*f+[\W_]*a+[\W_]*b+[\W_]*i+[\W_]*t+[\W_]*c+[\W_]*h+(?:[\W_]*e+s+)?\b/i
                ];
                focusedProfanity.push(...joinedProfanity);
                for (const term of focusedProfanity) {
                    const match = text.match(term);
                    if (match) return { index: match.index ?? 0, length: match[0].length };
                }

                return null;

                // ADJUSTABLE
                const profanity = [
                    /\bf+[\W_]*u+[\W_]*c+[\W_]*k+\b/i,
                    /\bh+[\W_]*o+[\W_]*l+[\W_]*y+\b/i,
                    /\bs+[\W_]*h+[\W_]*i+[\W_]*t+\b/i,
                    /\bb+[\W_]*i+[\W_]*t+[\W_]*c+[\W_]*h+\b/i,
                    /\ba+[\W_]*s+[\W_]*s+\b/i,
                    /\ba+[\W_]*s+[\W_]*s+[\W_]*h+[\W_]*o+[\W_]*l+[\W_]*e+\b/i,
                    /\bd+[\W_]*i+[\W_]*c+[\W_]*k+\b/i,
                    /\bp+[\W_]*i+[\W_]*s+[\W_]*s+\b/i,
                    /\bp+[\W_]*i+[\W_]*s+[\W_]*s+[\W_]*e+[\W_]*d+\b/i,
                    /\bb+[\W_]*a+[\W_]*s+[\W_]*t+[\W_]*a+[\W_]*r+[\W_]*d+\b/i,
                    /\bs+[\W_]*l+[\W_]*u+[\W_]*t+\b/i,
                    /\bw+[\W_]*h+[\W_]*o+[\W_]*r+[\W_]*e+\b/i,
                    /\bc+[\W_]*u+[\W_]*n+[\W_]*t+\b/i,
                    /\bg+[\W_]*o+[\W_]*d+[\W_]*d+[\W_]*a+[\W_]*m+[\W_]*n+\b/i,
                    /\bd+[\W_]*a+[\W_]*m+[\W_]*n+\b/i,
                    /\bh+[\W_]*e+[\W_]*l+[\W_]*l+\b/i,
                    /\bm+[\W_]*f+\b/i,
                    /\bmother[\W_]*f/i,
                    /\bb+[\W_]*a+[\W_]*d+[\W_]*[\s_-]*a+[\W_]*s+[\W_]*s+\b/i,
                    /\bd+[\W_]*u+[\W_]*m+[\W_]*b+[\W_]*[\s_-]*a+[\W_]*s+[\W_]*s+\b/i,
                    /d[\W_]*a[\W_]*m[\W_]*n+/i,
                    /\[b+[\W_]*l+[\W_]*e+[\W_]*e+[\W_]*p+[\W_]*!*\]/i,
                    /_/,
                    "dam",
                    /\ba+[\W_]*s+[\W_]*s+[\W_]*e+[\W_]*s+\b/i,
                    /\bs+[\W_]*h+[\W_]*i+[\W_]*t+[\W_]*t+[\W_]*y+\b/i,
                    /\bget\b/i,
                    /\bwhat[\W_]*a\b/i,
                    /\bthe[\W_]*a\b/i,
                    /\bpiece[\W_]*of\b/i,
                    /\bgod\b/i,
                    /\bj+[\W_]*e+[\W_]*s+[\W_]*u+[\W_]*s+\b/i,
                    "kind of",
                    "what a",
                    /\bf+[\W_]*u+[\W_]*n+[\W_]*n+[\W_]*i+[\W_]*e+[\W_]*s+[\W_]*t+[\W_]*[\s_-]*e+[\W_]*v+[\W_]*e+[\W_]*r+\b/i,
                    /\bfunniest\s+ever\b/i,
                    "[___]",
                    
                    // test words
                    stringToRegex("nephi"),
                    stringToRegex("church")
                ];

                return profanity.some(term =>
                    term instanceof RegExp
                    ? term.test(text)
                    : text.toLowerCase().includes(term.toLowerCase())
                );
            }

            function findProfanityMatches(text) {
                const matches = [];
                let offset = 0;

                for (let attempt = 0; attempt < 12 && offset < text.length; attempt++) {
                    const match = findProfanityMatch(text.slice(offset));
                    if (!match) break;

                    const index = offset + match.index;
                    matches.push({ index, length: match.length });
                    const nextOffset = index + Math.max(match.length, 1);
                    if (nextOffset <= offset) break;
                    offset = nextOffset;
                }

                return matches;
            }

            function shouldMuteVisibleCaption(text, currentTimeMs, state, playbackRate = 1) {
                if (!text.trim()) {
                    state.text = "";
                    return false;
                }

                if (text !== state.text || currentTimeMs < state.startMs) {
                    state.text = text;
                    // Visible captions commonly arrive after the audio.
                    state.startMs = currentTimeMs - Math.round(300 * playbackRate);
                }

                const matches = findProfanityMatches(text);
                const textLength = Math.max(text.length, 1);
                const assumedCaptionSpanMs = 1800;
                return matches.some(match => {
                    const estimatedStartMs = state.startMs +
                        (match.index / textLength) * assumedCaptionSpanMs - 260;
                    const estimatedDurationMs = Math.min(650, Math.max(350,
                        (match.length / textLength) * assumedCaptionSpanMs));
                    return currentTimeMs >= estimatedStartMs &&
                        currentTimeMs <= estimatedStartMs + estimatedDurationMs + 120;
                });
            }

            function shouldMute(captions, currentTimeMs) {
                // Stable baseline: use YouTube's own fragment timestamps and
                // the current/next fragment only.
                const segments = captions.flatMap(caption => caption.segments);
                const currentIndex = segments.findIndex((segment, index) =>
                    segment.timeMs <= currentTimeMs &&
                    (index === segments.length - 1 ||
                    segments[index + 1].timeMs > currentTimeMs)
                );

                if (currentIndex === -1) return false;

                for (let offset = 0; offset <= 1; offset++) {
                    const segment = segments[currentIndex + offset];
                    if (segment && containsProfanity(segment.text)) return true;
                }

                return false;
            }

            function getUniqueBlockedTerms(segments) {
                const terms = new Map();
                for (const segment of segments) {
                    for (const match of findProfanityMatches(segment.text)) {
                        const term = segment.text.slice(match.index, match.index + match.length);
                        const key = term.toLowerCase();
                        if (!terms.has(key)) terms.set(key, term);
                    }
                }
                return [...terms.values()];
            }

            function getTimedProfanityTarget(segments, currentTimeMs, playbackRate = 1) {
                // Use YouTube's timed word segments directly. Looking ahead by
                // the poll horizon catches a word before the next 50ms check.
                // Keep the cushion short in real time across playback speeds.
                const boundaryBufferRealMs = 25;
                const boundaryBufferMs = boundaryBufferRealMs * playbackRate;
                const lookAheadMs = Math.min(350, 180 * playbackRate);
                const effectiveTimeMs = currentTimeMs + lookAheadMs + boundaryBufferMs;
                const findIndexAt = timeMs => segments.findIndex((segment, index) =>
                    segment.timeMs <= timeMs &&
                    (index === segments.length - 1 || segments[index + 1].timeMs > timeMs)
                );

                const currentIndex = findIndexAt(currentTimeMs);
                const upcomingIndex = findIndexAt(effectiveTimeMs);
                const trailingIndex = findIndexAt(currentTimeMs - boundaryBufferMs);
                for (const index of new Set([currentIndex, upcomingIndex, trailingIndex])) {
                    const segment = segments[index];
                    if (segment && containsProfanity(segment.text)) {
                        const terms = findProfanityMatches(segment.text).map(match =>
                            segment.text.slice(match.index, match.index + match.length)
                        );
                        const endMs = segment.endMs ?? segments[index + 1]?.timeMs ?? segment.timeMs;
                        return {
                            startMs: segment.timeMs,
                            endMs,
                            bufferedStartMs: segment.timeMs - boundaryBufferMs,
                            bufferedEndMs: endMs + boundaryBufferMs,
                            bufferMs: boundaryBufferMs,
                            bufferRealMs: boundaryBufferRealMs,
                            lookAheadMs: Math.round(lookAheadMs),
                            terms
                        };
                    }
                }
                return null;
            }

            function enableCaptions() {
                const player = document.getElementById("movie_player");

                // Verify the player exists and has the API ready
                if (player && typeof player.setOption === 'function') {
                    try {
                        player.setOption("captions", "track", { languageCode: "en" });
                    } catch (e) {
                        console.error("Failed to set caption option:", e);
                    }
                }
            }
            function disableCaptions() {
                const player = document.getElementById("movie_player");

                if (player) {
                    try {
                        // 1. Force load the module first to ensure the player registers the API handle
                        if (typeof player.loadModule === 'function') {
                            player.loadModule("captions");
                        }

                        // 2. Unload the module to completely turn off and strip captions from the video frame
                        if (typeof player.unloadModule === 'function') {
                            player.unloadModule("captions");
                        } else if (typeof player.setOption === 'function') {
                            // Fallback method if unloadModule behaves strictly on certain player versions
                            player.setOption("captions", "track", {});
                        }
                    } catch (e) {
                        console.error("Failed to disable captions:", e);
                    }
                }
            }
            
            function wait(ms) {
                return new Promise(resolve => setTimeout(resolve, ms));
            }

            async function processCaptions() {
                const videoId = getCurrentVideoId() ?? location.href;
                let cache = window.__cyfTimedCaptionCache;
                if (cache?.videoId === videoId) {
                    if (cache.events?.length) return cache.events;
                    if (cache.pending) return cache.pending;
                    if (cache.retryAfter > Date.now()) return [];
                }

                cache = { videoId, events: null, pending: null, retryAfter: 0 };
                window.__cyfTimedCaptionCache = cache;
                cache.pending = (async () => {
                    try {
                        const events = await getYouTubeCaptions();
                        if (window.__cyfTimedCaptionCache !== cache ||
                            (getCurrentVideoId() ?? location.href) !== videoId) return [];

                        cache.pending = null;
                        if (events?.length && organizeCaptions(events).length) {
                            cache.events = events;
                        } else {
                            cache.retryAfter = Date.now() + 30000;
                        }
                        return events ?? [];
                    } catch (error) {
                        if (window.__cyfTimedCaptionCache === cache) {
                            cache.pending = null;
                            cache.retryAfter = Date.now() + 30000;
                        }
                        throw error;
                    }
                })();
                return cache.pending;
            }

            function waitForAdToFinish(player) {
                return new Promise(resolve => {
                    if (!player.classList.contains("ad-showing")) {
                        resolve();
                        return;
                    }

                    const observer = new MutationObserver(() => {
                        if (!player.classList.contains("ad-showing")) {
                            observer.disconnect();
                            resolve();
                        }
                    });

                    observer.observe(player, {
                        attributes: true,
                        attributeFilter: ["class"]
                    });
                });
            }

            function setFilterMute(player, muted, forceUnmute = false) {
                const video = document.querySelector("video.html5-main-video") ??
                    player.querySelector("video");

                if (muted) {
                    if (!window.__cyfVideoMuteState || window.__cyfVideoMuteState.video !== video) {
                        const playerMuted = typeof player.isMuted === "function"
                            ? Boolean(player.isMuted())
                            : null;
                        window.__cyfVideoMuteState = video
                            ? {
                                video,
                                muted: Boolean(video.muted || playerMuted === true),
                                videoMuted: Boolean(video.muted),
                                volume: video.volume
                            }
                            : null;
                    }
                    // Timed censoring should not change YouTube's visible mute toggle.
                    if (video) video.muted = true;
                    return;
                }

                if (forceUnmute) {
                    if (typeof player.unMute === "function") player.unMute();
                    if (video) video.muted = false;
                    window.__cyfVideoMuteState = null;
                } else if (window.__cyfVideoMuteState) {
                    const savedState = window.__cyfVideoMuteState;
                    // Restore the video element only; the player API state was not changed.
                    savedState.video.muted = savedState.videoMuted;
                    savedState.video.volume = savedState.volume;
                    window.__cyfVideoMuteState = null;
                }
            }

            async function filter(filterID) {
                // Ensure that this called filter function is the only one running.
                window.filterID += 1;

                if (filterID != window.filterID) return;

                const filterVideoId = getCurrentVideoId();
                window.__cyfFilterRuntime = {
                    state: "initializing",
                    startedAt: Date.now(),
                    heartbeat: Date.now(),
                    videoId: filterVideoId
                };

                if (window.profanityInterval) {
                    clearInterval(window.profanityInterval);
                }
                
                const player = document.getElementById("movie_player");

                if (!player) {
                    console.error("[ChromeYoutubeFilter] YouTube player was not found.");
                    if (!window.__cyfPlayerWaitObserver && document.documentElement) {
                        const observer = new MutationObserver(() => {
                            if (!document.getElementById("movie_player")) return;
                            observer.disconnect();
                            window.__cyfPlayerWaitObserver = null;
                            window.__cyfRestartFilter?.();
                        });
                        observer.observe(document.documentElement, { childList: true, subtree: true });
                        window.__cyfPlayerWaitObserver = observer;
                    }
                    return;
                }

                // Attach before waiting for timed-caption data. Keep the
                // observer alive across video navigation so captions are
                // masked as soon as the player replaces their text.
                ensureCaptionMaskObserver();
                console.log("[ChromeYoutubeFilter] Caption masking active");

                // A YouTube SPA navigation can reuse the same player element.
                // Clear a mute that this filter applied to the previous video.
                if (window.__cyfMutedByFilter) {
                    setFilterMute(player, false);
                    window.__cyfMutedByFilter = false;
                }

                if (document.readyState !== "complete") {
                    await new Promise(resolve =>
                        window.addEventListener("load", resolve, { once: true })
                    );
                }
                await waitForAdToFinish(player);

                if (filterID !== window.filterID) return;

                let timedCaptions = null;
                let timedCaptionSegments = [];
                try {
                    timedCaptions = organizeCaptions(await processCaptions());
                    timedCaptionSegments = timedCaptions.flatMap(caption => caption.segments);
                    console.log("[ChromeYoutubeFilter] Timed captions loaded:", timedCaptions.length);
                    console.log("[ChromeYoutubeFilter] Blocked caption windows:",
                        timedCaptions.filter(caption => findProfanityMatch(caption.text)).length);
                    console.log("[ChromeYoutubeFilter] Blocked timed segments:",
                        timedCaptionSegments.filter(segment => containsProfanity(segment.text)).length);
                    console.log("[ChromeYoutubeFilter] Segments with word offsets:",
                        timedCaptionSegments.filter(segment => segment.hasTimeOffset).length);
                } catch (error) {
                    timedCaptions = [];
                    console.warn("[ChromeYoutubeFilter] Timed captions unavailable; audio filter paused.", error.message);
                }
                const timingSummaryVideoId = filterVideoId ?? location.href;
                if (window.__cyfCaptionTimingSummaryVideoId !== timingSummaryVideoId) {
                    window.__cyfCaptionTimingSummaryVideoId = timingSummaryVideoId;
                    console.info("[ChromeYoutubeFilter] Caption timing summary:", {
                        videoId: filterVideoId,
                        events: timedCaptions.length,
                        blockedWindows: timedCaptions.filter(caption =>
                            findProfanityMatch(caption.text)
                        ).length,
                        blockedTimedSegments: timedCaptionSegments.filter(segment =>
                            containsProfanity(segment.text)
                        ).length,
                        offsetSegments: timedCaptionSegments.filter(segment =>
                            segment.hasTimeOffset
                        ).length,
                        usingCaptionLevelFallback:
                            window.__cyfWordTimingFallbackReportedFor === timingSummaryVideoId
                    });
                }
                let uniqueBlockedTerms = getUniqueBlockedTerms(timedCaptionSegments);
                console.log("[ChromeYoutubeFilter] Unique blocked terms (video start):", uniqueBlockedTerms);

                let isMuted = false;
                let mutedForInterval = null;
                let lastDecision = false;
                let blockedTermsLoggedAtEnd = false;
                let adWasShowing = false;
                let lastNonAdAudioMuted = null;
                let adAudioBeforeStart = null;
                let lastCaptionRetryAt = 0;
                const visibleCaptionState = { text: "", startMs: 0 };

                function markFilterHeartbeat() {
                    if (window.__cyfFilterRuntime?.videoId !== filterVideoId) return;
                    window.__cyfFilterRuntime.state = "active";
                    window.__cyfFilterRuntime.heartbeat = Date.now();
                }

                function restoreAdAudioIfNeeded() {
                    if (adAudioBeforeStart?.muted !== false) return;

                    const video = document.querySelector("video.html5-main-video") ??
                        player.querySelector("video");
                    const playerMuted = typeof player.isMuted === "function" && player.isMuted();
                    if (!playerMuted && !video?.muted) return;

                    if (typeof player.unMute === "function") player.unMute();
                    if (video) video.muted = false;
                    console.log("[ChromeYoutubeFilter] Ad audio restored");
                }

                console.log("[ChromeYoutubeFilter] Filter active", { url: location.href });

                window.profanityInterval = setInterval(() => {
                    if (filterID !== window.filterID) return;

                    if (!timedCaptionSegments.length && Date.now() - lastCaptionRetryAt >= 30000) {
                        lastCaptionRetryAt = Date.now();
                        processCaptions().then(events => {
                            if (filterID !== window.filterID || !events?.length) return;
                            timedCaptions = organizeCaptions(events);
                            timedCaptionSegments = timedCaptions.flatMap(caption => caption.segments);
                            uniqueBlockedTerms = getUniqueBlockedTerms(timedCaptionSegments);
                            console.log("[ChromeYoutubeFilter] Timed captions recovered:", timedCaptions.length);
                            console.log("[ChromeYoutubeFilter] Unique blocked terms (captions recovered):", uniqueBlockedTerms);
                        }).catch(() => {});
                    }

                    const currentTimeMs = player.getCurrentTime() * 1000;
                    const playbackRate = Number(player.getPlaybackRate?.() || 1);
                    const video = document.querySelector("video.html5-main-video") ??
                        player.querySelector("video");
                    const playerMuted = typeof player.isMuted === "function" && player.isMuted();
                    const adShowing = player.classList.contains("ad-showing") ||
                        !!player.querySelector(
                            ".ytp-ad-player-overlay, .ad-interrupting, .ytp-ad-preview-container, " +
                            ".ytp-ad-message-container, .ytp-ad-skip-button, .ytp-ad-skip-button-modern"
                        );
                    if (adShowing) {
                        if (!adWasShowing) {
                            const savedMuteState = window.__cyfVideoMuteState?.video === video
                                ? window.__cyfVideoMuteState
                                : null;
                            const filterOwnsMute = isMuted || window.__cyfMutedByFilter;
                            adAudioBeforeStart = {
                                muted: savedMuteState
                                    ? savedMuteState.muted
                                    : filterOwnsMute
                                        ? false
                                        : (lastNonAdAudioMuted ?? Boolean(video?.muted || playerMuted))
                            };
                            adWasShowing = true;
                        }

                        if (isMuted || window.__cyfMutedByFilter) {
                            isMuted = false;
                            if (adAudioBeforeStart?.muted === false) {
                                setFilterMute(player, false, true);
                            } else {
                                setFilterMute(player, false);
                            }
                            window.__cyfMutedByFilter = false;
                            mutedForInterval = null;
                            console.log("[ChromeYoutubeFilter] Ad detected; MUTE OFF");
                        }
                        visibleCaptionState.text = "";
                        markFilterHeartbeat();
                        return;
                    }
                    if (video?.ended && !blockedTermsLoggedAtEnd) {
                        blockedTermsLoggedAtEnd = true;
                        console.log("[ChromeYoutubeFilter] Unique blocked terms (video end):", uniqueBlockedTerms);
                    }
                    if (adWasShowing) {
                        visibleCaptionState.text = "";
                        adWasShowing = false;
                        restoreAdAudioIfNeeded();
                        adAudioBeforeStart = null;
                    }
                    lastNonAdAudioMuted = Boolean(video?.muted || playerMuted);
                    const captionText = [...document.querySelectorAll(".ytp-caption-segment")]
                        .map(segment => segment.dataset.cyfOriginalText ?? segment.textContent ?? "")
                        .join(" ");
                    ensureCaptionMaskObserver();
                    maskVisibleCaptions();
                    const visibleDecision = shouldMuteVisibleCaption(
                        captionText,
                        currentTimeMs,
                        visibleCaptionState,
                        playbackRate
                    );
                    // Visible captions are for masking only. They can span
                    // multiple sentences, so they must never drive audio mute.
                    const matchedMuteInterval = timedCaptions
                        ? getTimedProfanityTarget(timedCaptionSegments, currentTimeMs, playbackRate)
                        : null;
                    const profanityDetected = Boolean(matchedMuteInterval);

                    if (profanityDetected && !isMuted) {
                        isMuted = true;
                        mutedForInterval = matchedMuteInterval;
                        setFilterMute(player, true);
                        window.__cyfMutedByFilter = true;
                        console.log("[ChromeYoutubeFilter] MUTE ON", {
                            terms: mutedForInterval.terms,
                            actualMs: Math.round(currentTimeMs),
                            targetStartMs: Math.round(mutedForInterval.startMs),
                            targetEndMs: Math.round(mutedForInterval.endMs),
                            bufferedStartMs: Math.round(mutedForInterval.bufferedStartMs),
                            bufferedEndMs: Math.round(mutedForInterval.bufferedEndMs),
                            bufferMs: mutedForInterval.bufferMs,
                            bufferRealMs: mutedForInterval.bufferRealMs,
                            lookAheadMs: mutedForInterval.lookAheadMs,
                            playbackRate
                        });
                    } else if (!profanityDetected && isMuted) {
                        isMuted = false;
                        setFilterMute(player, false);
                        window.__cyfMutedByFilter = false;
                        console.log("[ChromeYoutubeFilter] MUTE OFF", {
                            terms: mutedForInterval?.terms ?? [],
                            actualMs: Math.round(currentTimeMs),
                            targetStartMs: mutedForInterval ? Math.round(mutedForInterval.startMs) : null,
                            targetEndMs: mutedForInterval ? Math.round(mutedForInterval.endMs) : null,
                            bufferedStartMs: mutedForInterval ? Math.round(mutedForInterval.bufferedStartMs) : null,
                            bufferedEndMs: mutedForInterval ? Math.round(mutedForInterval.bufferedEndMs) : null,
                            bufferMs: mutedForInterval?.bufferMs ?? null,
                            bufferRealMs: mutedForInterval?.bufferRealMs ?? null,
                            playbackRate
                        });
                        mutedForInterval = null;
                    }
                    if (profanityDetected !== lastDecision) lastDecision = profanityDetected;
                    markFilterHeartbeat();
                }, 50);
            }

            window.filterID = 0;

            window.__cyfRestartFilter = () => {
                if (!location.href.includes("watch?") && !location.href.includes("shorts")) {
                    if (window.profanityInterval) clearInterval(window.profanityInterval);
                    window.profanityInterval = null;
                    return;
                }
                filter(window.filterID + 1);
            };
            if (!window.__cyfNavigationHandlerInstalled) {
                window.addEventListener("yt-navigate-finish", () =>
                    window.__cyfRestartFilter?.()
                );
                window.__cyfNavigationHandlerInstalled = true;
            }

            // Start immediately on a video page; later SPA navigations use one
            // persistent handler that always calls the newest filter closure.
            if (location.href.includes("watch?") || location.href.includes("shorts")) filter(1);
        })
    }

    async ReloadTabs(tabUrls=["https"]) {
        const pageIds = await this.FindTabs(tabUrls);

        console.log("[ChromeYoutubeFilter] Reloading pages:", pageIds);

        const initScript = `(() => {
            window.__cyfCaptionEvents = null;
            window.__cyfCaptionRequestUrl = null;
            window.__cyfCaptionVideoId = null;
            const isCaptionUrl = url => String(url ?? "").includes("/api/timedtext");
            const videoIdFromUrl = value => {
                try {
                    const url = new URL(value, location.href);
                    return url.searchParams.get("v") ??
                        url.pathname.match(/\\/(?:shorts|embed|live)\\/([^/?]+)/)?.[1] ?? null;
                } catch {
                    return null;
                }
            };
            const save = (body, requestUrl) => {
                try {
                    const parsed = JSON.parse(body);
                    if (parsed?.events?.length) {
                        window.__cyfCaptionEvents = parsed.events;
                        window.__cyfCaptionRequestUrl = String(requestUrl ?? "");
                        window.__cyfCaptionVideoId = videoIdFromUrl(requestUrl);
                        return;
                    }
                } catch {}
                const nodes = [...String(body).matchAll(/<text\\b([^>]*)>([\\s\\S]*?)<\\/text>/g)];
                if (!nodes.length) return;
                window.__cyfCaptionEvents = nodes.map(([, attributes, value]) => {
                    const attr = name => attributes.match(new RegExp(name + '=\\"([^\\"]*)\\"'))?.[1] ?? "0";
                    return {
                        tStartMs: Number(attr("start")) * 1000,
                        dDurationMs: Number(attr("dur")) * 1000,
                        segs: [{ utf8: value
                            .replace(/&amp;/g, "&")
                            .replace(/&lt;/g, "<")
                            .replace(/&gt;/g, ">")
                            .replace(/&quot;/g, '\"')
                            .replace(/&#39;/g, "'") }]
                    };
                });
                window.__cyfCaptionRequestUrl = String(requestUrl ?? "");
                window.__cyfCaptionVideoId = videoIdFromUrl(requestUrl);
            };
            const originalOpen = XMLHttpRequest.prototype.open;
            const originalSend = XMLHttpRequest.prototype.send;
            XMLHttpRequest.prototype.open = function(method, url, ...args) {
                this.__cyfCaptionRequest = isCaptionUrl(url);
                this.__cyfCaptionRequestUrl = String(url ?? "");
                return originalOpen.call(this, method, url, ...args);
            };
            XMLHttpRequest.prototype.send = function(...args) {
                if (this.__cyfCaptionRequest) {
                    this.addEventListener("load", () =>
                        save(this.responseText, this.__cyfCaptionRequestUrl), { once: true });
                }
                return originalSend.apply(this, args);
            };
            const originalFetch = window.fetch;
            window.fetch = async function(...args) {
                const response = await originalFetch.apply(this, args);
                const requestUrl = args[0]?.url ?? args[0];
                if (isCaptionUrl(requestUrl)) {
                    response.clone().text().then(body => save(body, requestUrl)).catch(() => {});
                }
                return response;
            };
            window.__cyfCaptionCaptureInstalled = true;
        })()`;

        for (const pageId of pageIds) {
            try {
                await this.client.callTool({
                    name: "navigate_page",
                    arguments: { pageId, type: "reload", initScript }
                });
            } catch (error) {
                console.error(`[ChromeYoutubeFilter] Could not reload page ${pageId}:`, error.message);
            }
        }
    }

    async arePrimed(triggers, autoPrime=true) {
        const pageIds = await this.FindTabs(["https"]);

        if (pageIds.length === 0) {
            console.log("[ChromeYoutubeFilter] No browser pages found.");
        }

        let rvalue = {
            boolean: true,
            toBePrimed: []
        };
        
        for (const pageId of pageIds) {
            if (!(await this.isPrimed(triggers, pageId))) {

                // console.log(`Priming ${pageId}`)

                rvalue.boolean = false;
                rvalue.toBePrimed.push(pageId);

                if (autoPrime) {
                    const script = `() => {
                        window.registeredListeners ??= [];

                        const triggers = ${JSON.stringify(triggers)};

                        const handler = () => {};

                        for (const trigger of triggers) {
                            window.addEventListener(trigger, handler, { once: true });

                            window.registeredListeners.push({
                                trigger: trigger,
                                handler: handler
                            });
                        }
                    }`;
        
                    await this.ExecuteCommand(pageId, script);

                    // console.log(`${pageId} primed`)
                }
            }
        }

        return rvalue;
    }

    async isPrimed(triggers, pageId) {
        const result = await this.GetTabEventListeners(pageId);
        const listeners = result?.content?.[0]?.text;
        
        if (listeners != undefined) {
            for (const trigger of triggers) {
                if (!listeners.includes(trigger)) {
                    return false;
                }
            }
        } else {
            return false;
        }
        return true;
    }

    async GetTabEventListeners(pageId) {
        try {
            return await this.RetrieveCommand(pageId, () => {
                const triggers = window.registeredListeners?.map(listener => listener.trigger) ?? [];
                const isVideoPage = location.href.includes("watch?") ||
                    location.pathname.includes("/shorts/");
                if (!isVideoPage) return triggers;

                const runtime = window.__cyfFilterRuntime;
                const player = document.getElementById("movie_player");
                const currentVideoId = new URL(location.href).searchParams.get("v") ??
                    location.pathname.match(/\/(?:shorts|embed|live)\/([^/?]+)/)?.[1] ??
                    player?.getVideoData?.()?.video_id ??
                    player?.getPlayerResponse?.()?.videoDetails?.videoId ??
                    null;
                const runtimeFresh = runtime?.state === "active"
                    ? (document.hidden || Date.now() - runtime.heartbeat < 15000)
                    : runtime?.state === "initializing" && Date.now() - runtime.startedAt < 120000;
                const videoMatches = !runtime?.videoId || !currentVideoId ||
                    runtime.videoId === currentVideoId;
                if (!runtimeFresh || !videoMatches) return [];
                return triggers;
            });
        } catch (error) {
            console.error(`[ChromeYoutubeFilter] Could not inspect page ${pageId}:`, error.message);
            return null;
        }
    }

    async TurnOnProfanityFilters(filteredIds=null) {
        let tabIds = await this.FindTabs(["youtube.com"]);
        let newTabIds = [];

        if (filteredIds != null) {
            for (const tabId of tabIds) {
                if (filteredIds.includes(tabId)) {
                    newTabIds.push(tabId);
                }
            }
        } else {
            newTabIds = tabIds;
        }

        console.log("[ChromeYoutubeFilter] Attaching to YouTube pages:", newTabIds);

        for (const tabId of newTabIds) {
            await this.TurnOnProfanityFilter(tabId);
        }
    }

    async GetStringedTabs() {
        try {
            const tabResult = await this.client.callTool({
                name: "list_pages",
                arguments: {}
            });

            return tabResult.content[0].text;
        } catch (error) {
            console.error("GetStringedTabs failed:", error);
            console.error("Error message:", error.message);
            console.error("Stack:", error.stack);
        }
    }

    async GetTabs() {
        const tabs = await this.GetStringedTabs();
        if (!tabs) return [];
        let newtabs = await tabs.replace("## Pages\n", "");
        newtabs = await newtabs.replace(" [selected]", "");
        newtabs = await newtabs.split("\n");
        
        return newtabs
    }
    
    async FindTabs(Indicators) {
        
        let tabs = await this.GetTabs()
        
        const rList = []
        
        let index = 1
        

        tabs.forEach(tab => {
            Indicators.forEach(Indicator => {
                if (tab.toLowerCase().includes(Indicator.toLowerCase())) {
                    rList.push(index)
                }
            });
            index++
        });

        return [...new Set(rList)]
    }

    async GetTab(pageId, script) {
        try {
            await this.client.callTool({
                name: "select_page",
                arguments: {
                    pageId: pageId
                }
            });
    
            const playerResult = await this.client.callTool({
                name: "evaluate_script",
                arguments: {
                    pageId: pageId,
                    function: script
                }
            });
            return playerResult.content[0].text

        } catch (error) {
            console.error("Error:", error);
        }
    }

    async ExecuteCommand(pageId, executedFunction) {
        try {
            return await this.client.callTool({
            name: "evaluate_script",
            arguments: {
                pageId: pageId,
                function: `${executedFunction}`
            }
            });
        } catch (error) {
            console.error(`[ChromeYoutubeFilter] Could not run script on page ${pageId}:`, error.message);
            return null;
        }
    }
    async RetrieveCommand(pageId, executedFunction) {
        return await this.client.callTool({
            name: "evaluate_script",
            arguments: {
                pageId: pageId,
                function: `${executedFunction}`
            }
        });
    }

    wait(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }




    // Other Stuff

    static GetYoutubeScript() {
        return `() => {
            const player = document.querySelector("#movie_player");
            const video = document.querySelector("video");

            const response = player?.getPlayerResponse?.();

            return {
                title: document.title,
                url: location.href,
                videoFound: !!video,
                currentTime: video?.currentTime ?? null,
                playerFound: !!player,
                captionTracks:
                    response?.captions
                        ?.playerCaptionsTracklistRenderer
                        ?.captionTracks
                        ?.map(track => ({
                            language: track.languageCode,
                            kind: track.kind ?? "manual",
                            name: track.name?.simpleText,
                            baseUrl: track.baseUrl
                        })) ?? []
            };
        }`
    }

    async GetCaptions(pageId) {
        const rvalue = await this.RetrieveCommand(pageId, 
            () => {
                // 1. Check for previously requested captions
                const requests = performance.getEntriesByType("resource");

                const captionRequests = requests.filter(request =>
                    request.name.includes("/api/timedtext")
                );

                // console.log("Previous caption requests:", captionRequests);

                // 2. If none exist, prepare to intercept future requests
                return new Promise((resolve, reject) => {
                    const originalOpen = XMLHttpRequest.prototype.open;
                    const originalSend = XMLHttpRequest.prototype.send;

                    let completed = false;

                    function cleanup() {
                        XMLHttpRequest.prototype.open = originalOpen;
                        XMLHttpRequest.prototype.send = originalSend;
                    }

                    XMLHttpRequest.prototype.open = function(method, url, ...args) {
                        this._transcriptRequest =
                            String(url).includes("/api/timedtext");

                        return originalOpen.call(this, method, url, ...args);
                    };

                    XMLHttpRequest.prototype.send = function(...args) {
                        if (this._transcriptRequest) {
                            this.addEventListener("load", function() {
                                if (completed) return;

                                try {
                                    const data = JSON.parse(this.responseText);

                                    if (!data?.events) {
                                        throw new Error("No transcript events found.");
                                    }

                                    completed = true;
                                    cleanup();
                                    resolve(data.events);

                                } catch (error) {
                                    completed = true;
                                    cleanup();
                                    reject(error);
                                }
                            });
                        }

                        return originalSend.apply(this, args);
                    };
                });
            }
        );

        return JSON.parse(
            rvalue.content[0].text.match(/```json\n([\s\S]*?)\n```/)[1]
        );
    }

    static organizeCaptions(captions) {
        return captions.flatMap(caption => {
            if (!caption.segs) return [];

            const segments = caption.segs
            .filter(segment =>
                    typeof segment.utf8 === "string" &&
                    segment.utf8 !== "\n"
                   )
            .map(segment => ({
                text: segment.utf8,
                timeMs: caption.tStartMs + (segment.tOffsetMs ?? 0)
            }));

            const text = segments.map(segment => segment.text).join("");

            if (!text.trim()) return [];

            return [{
                startMs: caption.tStartMs,
                durationMs: caption.dDurationMs,
                text,
                segments
            }];
        });
    }

    async enableCaptions(pageId) {
        return await this.RetrieveCommand(pageId, () => {
            const player = document.getElementById("movie_player");

            player.setOption("captions", "track", {
                languageCode: "en"
            });

            return "Executed";
        });
    }
}



