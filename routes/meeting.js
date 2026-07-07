const express = require("express");
const router = express.Router();
const controller = require("../controllers/meeting");
const authUser = require("../middleware/auth");
const upload = require("../middleware/multer");

router.post("/instant", authUser, upload.none(), controller.startInstantMeeting);
router.post("/later", authUser, upload.none(), controller.createMeetingForLater);
router.post("/schedule", authUser, upload.none(), controller.scheduleMeeting);
router.post("/join/:meetingCode", authUser, controller.joinMeeting);

router.get("/requests/:meetingId", authUser, controller.getJoinRequests);
router.post("/accept", authUser, upload.none(), controller.acceptJoinRequest);
router.post("/reject", authUser, upload.none(), controller.rejectJoinRequest);
router.post("/end/:meetingId", authUser, controller.endMeeting);
router.get("/participants/:meetingId", authUser, controller.getParticipants);

module.exports = router;
