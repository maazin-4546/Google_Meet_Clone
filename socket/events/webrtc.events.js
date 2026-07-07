module.exports = (io, socket) => {
    socket.on("offer", ({ meetingId, offer, targetId, displayName, participantId }) => {
        io.to(targetId).emit("offer", {
            offer,
            sender: socket.id,
            participantId: participantId || socket.participantId,
            displayName: displayName || socket.displayName,
            meetingId,
        });
    });

    socket.on("answer", ({ meetingId, answer, targetId }) => {
        io.to(targetId).emit("answer", {
            answer,
            sender: socket.id,
            participantId: socket.participantId,
            meetingId,
        });
    });

    socket.on("ice-candidate", ({ meetingId, candidate, targetId }) => {
        if (!targetId || !candidate) return;
        io.to(targetId).emit("ice-candidate", {
            candidate,
            sender: socket.id,
            participantId: socket.participantId,
            meetingId,
        });
    });
};
