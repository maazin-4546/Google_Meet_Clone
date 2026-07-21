require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const morgan = require("morgan");
const cors = require("cors");
const i18n = require("./config/multilingual");
const connectDB = require("./config/database");
const { initSocket, initSocketHandlers } = require("./config/socket");

const app = express();
const PORT = process.env.PORT;

// Mongodb
connectDB()

// CORS
app.use(
    cors({
        origin: [
            "https://noorimeet.techtrial.work",
            "https://localhost:5173/",
            "https://192.168.1.13:5173/"
        ],
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(morgan("dev"));

// i18n (Multilingual)
app.use(i18n.init);
app.use((req, res, next) => {
    const lang = req.headers["accept-language"] || "en";
    i18n.setLocale(req, lang);
    next();
});

app.use("/api/user", require("./routes/user"));
app.use("/api/meeting", require("./routes/meeting"));

app.get("/join/:meetingCode", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// 404 Handler
app.use((req, res) => {
    res.status(404).json({ success: false, message: req.__("route_not_found") });
});

// Global Error Handler
app.use((err, req, res, next) => {
    return res.status(err.statusCode || 500).json({
        success: false,
        message: err.message || req.__("something_went_wrong"),
    });
});

const server = http.createServer(app);
const io = initSocket(server);
app.set("io", io);
initSocketHandlers(io);

server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});