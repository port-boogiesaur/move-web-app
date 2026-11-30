const express = require("express");
const authenticateToken = require("../middleware/auth.middleware");
const { listPlays, createPlay, deletePlay, getLeaderboard } = require("../controllers/plays.controller");

const router = express.Router();
router.use(authenticateToken);
router.get("/", listPlays);
router.post("/", createPlay);
router.delete("/:playId", deletePlay);
router.get("/leaderboard", getLeaderboard);

module.exports = router;
