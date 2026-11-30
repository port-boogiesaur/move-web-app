const express = require("express");
const authenticateToken = require("../middleware/auth.middleware");
const optionalAuth = require("../middleware/optionalAuth.middleware");
const {
  listTournaments,
  createTournament,
  registerForTournament,
  withdrawFromTournament,
} = require("../controllers/tournaments.controller");

const router = express.Router();
router.get("/", optionalAuth, listTournaments);
router.post("/", authenticateToken, createTournament);
router.post("/:tournamentId/registrations", authenticateToken, registerForTournament);
router.delete("/:tournamentId/registrations", authenticateToken, withdrawFromTournament);

module.exports = router;
