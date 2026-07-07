module.exports = (io, socket) => {
    socket.on("offer", ({ meetingId, offer, targetId, fullName, userId }) => {
        io.to(targetId).emit("offer", {
            offer,
            sender: socket.id,
            userId: userId || socket.userId,
            fullName,
            meetingId,
        });
    });

    socket.on("answer", ({ meetingId, answer, targetId }) => {
        io.to(targetId).emit("answer", {
            answer,
            sender: socket.id,
            userId: socket.userId,
            meetingId,
        });
    });

    socket.on("ice-candidate", ({ meetingId, candidate, targetId }) => {
        if (!targetId || !candidate) return;
        io.to(targetId).emit("ice-candidate", {
            candidate,
            sender: socket.id,
            userId: socket.userId,
            meetingId,
        });
    });
};
