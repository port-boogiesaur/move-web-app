const express = require("express");
const authenticateToken = require("../middleware/auth.middleware");
const { listMessages, listRooms, sendMessage } = require("../controllers/activityMessages.controller");

const router = express.Router();
router.get("/rooms", authenticateToken, listRooms);
router.get("/:activityId/messages", authenticateToken, listMessages);
router.post("/:activityId/messages", authenticateToken, sendMessage);

module.exports = router;
