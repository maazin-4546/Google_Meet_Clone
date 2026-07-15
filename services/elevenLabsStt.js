const WebSocket = require("ws");

const SAMPLE_RATE = 16000;
const AUDIO_FORMAT = "pcm_16000";
const MODEL_ID = "scribe_v2_realtime";
const ELEVEN_LABS_WS_BASE = "wss://api.elevenlabs.io/v1/speech-to-text/realtime";

const sessions = new Map();

const getApiKey = () => process.env.ELEVEN_LABS_SECRET_KEY;

const isConfigured = () => Boolean(getApiKey());

const getSubtitleConfig = () => ({
    enabled: isConfigured(),
    modelId: MODEL_ID,
    audioFormat: AUDIO_FORMAT,
    sampleRate: SAMPLE_RATE,
    channels: 1,
    encoding: "pcm_s16le",
    commitStrategy: "vad",
    recommendedChunkMs: 100,
});

const buildRecognizerUrl = () => {
    const params = new URLSearchParams({
        model_id: MODEL_ID,
        audio_format: AUDIO_FORMAT,
        commit_strategy: "vad",
        vad_silence_threshold_secs: "1.2",
        include_language_detection: "true",
    });

    return `${ELEVEN_LABS_WS_BASE}?${params.toString()}`;
};

const closeSession = (socketId) => {
    const session = sessions.get(socketId);
    if (!session) return;

    sessions.delete(socketId);

    try {
        if (session.recognizer.readyState === WebSocket.OPEN || session.recognizer.readyState === WebSocket.CONNECTING) {
            session.recognizer.close();
        }
    } catch (_) {
        // ignore close errors
    }
};

const startSession = ({ socketId, onTranscript, onError, onReady }) => {
    if (!isConfigured()) {
        throw new Error("Speech-to-text is not configured");
    }

    closeSession(socketId);

    const recognizer = new WebSocket(buildRecognizerUrl(), {
        headers: { "xi-api-key": getApiKey() },
    });

    const session = {
        recognizer,
        ready: false,
        pendingChunks: [],
    };

    sessions.set(socketId, session);

    recognizer.on("open", () => {
        // wait for session_started before marking ready
    });

    recognizer.on("message", (raw) => {
        let event;
        try {
            event = JSON.parse(raw.toString());
        } catch (_) {
            return;
        }

        const type = event.message_type;

        if (type === "session_started") {
            session.ready = true;
            onReady?.(event);

            while (session.pendingChunks.length) {
                const chunk = session.pendingChunks.shift();
                recognizer.send(chunk);
            }
            return;
        }

        if (type === "partial_transcript") {
            onTranscript?.({
                text: event.text || "",
                isFinal: false,
            });
            return;
        }

        if (type === "committed_transcript" || type === "committed_transcript_with_timestamps") {
            onTranscript?.({
                text: event.text || "",
                isFinal: true,
                languageCode: event.language_code || null,
            });
            return;
        }

        if (
            type === "error" ||
            type === "auth_error" ||
            type === "quota_exceeded" ||
            type === "input_error" ||
            type === "transcriber_error" ||
            type === "rate_limited" ||
            type === "queue_overflow" ||
            type === "resource_exhausted" ||
            type === "session_time_limit_exceeded" ||
            type === "chunk_size_exceeded" ||
            type === "insufficient_audio_activity" ||
            type === "unaccepted_terms"
        ) {
            onError?.({
                type,
                message: event.error || "Speech-to-text error",
            });
            closeSession(socketId);
        }
    });

    recognizer.on("error", (error) => {
        onError?.({
            type: "connection_error",
            message: error.message || "Failed to connect to speech-to-text service",
        });
        closeSession(socketId);
    });

    recognizer.on("close", () => {
        if (sessions.get(socketId)?.recognizer === recognizer) {
            sessions.delete(socketId);
        }
    });

    return session;
};

const sendAudioChunk = (socketId, audioBase64, { commit = false } = {}) => {
    const session = sessions.get(socketId);
    if (!session || !audioBase64) return false;

    const payload = JSON.stringify({
        message_type: "input_audio_chunk",
        audio_base_64: audioBase64,
        commit: Boolean(commit),
        sample_rate: SAMPLE_RATE,
    });

    if (!session.ready || session.recognizer.readyState !== WebSocket.OPEN) {
        if (session.pendingChunks.length < 50) {
            session.pendingChunks.push(payload);
        }
        return true;
    }

    session.recognizer.send(payload);
    return true;
};

const hasSession = (socketId) => sessions.has(socketId);

module.exports = {
    isConfigured,
    getSubtitleConfig,
    startSession,
    sendAudioChunk,
    closeSession,
    hasSession,
    SAMPLE_RATE,
    AUDIO_FORMAT,
};
