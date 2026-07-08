module.exports = (io, socket) => {
    socket.on("screen-share", ({ meetingId, active }) => {
        const roomId = (meetingId || socket.data.meetingId)?.toString();
        if (!roomId) return;

        socket.to(roomId).emit("screen-share", {
            active,
            sender: socket.id,
            participantId: socket.participantId,
            displayName: socket.displayName,
            meetingId: roomId,
        });
    });

    socket.on("screen-record", ({ meetingId, active }) => {
        const roomId = (meetingId || socket.data.meetingId)?.toString();
        if (!roomId) return;

        socket.to(roomId).emit("screen-record", {
            active: Boolean(active),
            sender: socket.id,
            participantId: socket.participantId,
            displayName: socket.displayName,
            meetingId: roomId,
        });
    });
};
