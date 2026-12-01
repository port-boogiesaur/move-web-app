const express = require("express");
const authenticateToken = require("../middleware/auth.middleware");
const optionalAuth = require("../middleware/optionalAuth.middleware");
const {
  listTournaments,
  createTournament,
  trackTournament,
  untrackTournament,
} = require("../controllers/tournaments.controller");

const router = express.Router();
router.get("/", optionalAuth, listTournaments);
router.post("/", authenticateToken, createTournament);
router.post("/:tournamentId/tracking", authenticateToken, trackTournament);
router.delete("/:tournamentId/tracking", authenticateToken, untrackTournament);
router.post("/:tournamentId/registrations", authenticateToken, trackTournament);
router.delete("/:tournamentId/registrations", authenticateToken, untrackTournament);

module.exports = router;
