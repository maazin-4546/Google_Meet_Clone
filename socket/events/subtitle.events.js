const elevenLabsStt = require("../../services/elevenLabsStt");

const SILENT_COMMIT_CHUNK = Buffer.alloc(3200).toString("base64"); // ~100ms silence @ 16kHz mono PCM16

const getRoomId = (meetingId, socket) => (meetingId || socket.data?.meetingId || socket.meetingId)?.toString();

const buildSubtitlePayload = (socket, { text, isFinal, languageCode }) => ({
    text,
    isFinal: Boolean(isFinal),
    languageCode: languageCode || null,
    participantId: socket.participantId,
    displayName: socket.displayName,
    socketId: socket.id,
    meetingId: socket.data?.meetingId || socket.meetingId,
    timestamp: Date.now(),
});

module.exports = (io, socket) => {
    const stopSubtitles = ({ notify = true } = {}) => {
        if (!elevenLabsStt.hasSession(socket.id)) return;

        elevenLabsStt.closeSession(socket.id);
        if (!notify) return;

        const roomId = getRoomId(null, socket);
        if (!roomId) return;

        const payload = {
            participantId: socket.participantId,
            displayName: socket.displayName,
            socketId: socket.id,
            meetingId: roomId,
        };

        socket.emit("subtitle-stopped", payload);
        socket.to(roomId).emit("subtitle-stopped", payload);
    };

    socket.on("subtitle-start", ({ meetingId, languageCode } = {}, callback) => {
        let acknowledged = false;

        const ack = (payload) => {
            if (acknowledged || typeof callback !== "function") return;
            acknowledged = true;
            callback(payload);
        };

        try {
            const roomId = getRoomId(meetingId, socket);
            if (!roomId) {
                return ack({ success: false, message: "Join the meeting room first" });
            }

            if (!elevenLabsStt.isConfigured()) {
                return ack({ success: false, message: "Speech-to-text is not configured on the server" });
            }

            if (elevenLabsStt.hasSession(socket.id)) {
                elevenLabsStt.closeSession(socket.id);
            }

            elevenLabsStt.startSession({
                socketId: socket.id,
                onReady: () => {
                    const payload = {
                        participantId: socket.participantId,
                        displayName: socket.displayName,
                        socketId: socket.id,
                        meetingId: roomId,
                        config: elevenLabsStt.getSubtitleConfig(),
                    };

                    socket.emit("subtitle-started", payload);
                    socket.to(roomId).emit("subtitle-started", payload);
                    ack({ success: true, ...payload });
                },
                onTranscript: ({ text, isFinal, languageCode: detectedLanguage }) => {
                    const trimmed = text?.trim();
                    if (!trimmed) return;

                    const payload = buildSubtitlePayload(socket, {
                        text: trimmed,
                        isFinal,
                        languageCode: detectedLanguage || languageCode || null,
                    });

                    io.to(roomId).emit("subtitle", payload);
                },
                onError: (error) => {
                    socket.emit("subtitle-error", {
                        message: error.message,
                        type: error.type,
                    });
                    ack({ success: false, message: error.message, type: error.type });
                    stopSubtitles({ notify: true });
                },
            });
        } catch (error) {
            socket.emit("subtitle-error", { message: error.message });
            ack({ success: false, message: error.message });
        }
    });

    socket.on("subtitle-audio", ({ meetingId, audio, commit } = {}) => {
        try {
            const roomId = getRoomId(meetingId, socket);
            if (!roomId || !audio) return;

            if (!elevenLabsStt.hasSession(socket.id)) {
                socket.emit("subtitle-error", {
                    message: "Subtitle session not started. Emit subtitle-start first.",
                });
                return;
            }

            elevenLabsStt.sendAudioChunk(socket.id, audio, { commit });
        } catch (error) {
            socket.emit("subtitle-error", { message: error.message });
        }
    });

    socket.on("subtitle-commit", ({ meetingId } = {}) => {
        try {
            const roomId = getRoomId(meetingId, socket);
            if (!roomId || !elevenLabsStt.hasSession(socket.id)) return;

            elevenLabsStt.sendAudioChunk(socket.id, SILENT_COMMIT_CHUNK, { commit: true });
        } catch (error) {
            socket.emit("subtitle-error", { message: error.message });
        }
    });

    socket.on("subtitle-stop", () => {
        stopSubtitles({ notify: true });
    });

    socket.on("disconnect", () => {
        stopSubtitles({ notify: true });
    });
};
