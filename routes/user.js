const express = require("express");
const router = express.Router();
const controller = require("../controllers/user");
const upload = require("../middleware/multer");
const authUser = require("../middleware/auth");

router.post("/register", upload.single("profilePicture"), controller.register);
router.post("/google-login", upload.single("profilePicture"), controller.googleLogin);
router.post("/verify-otp", upload.none(), controller.verifyOtp);
router.post("/login", upload.none(), controller.login);
router.get("/profile", authUser, controller.viewProfile);
router.put("/profile", authUser, upload.single("profilePicture"), controller.updateProfile);

module.exports = router;
