const express = require("express");
const authenticateToken = require("../middleware/auth.middleware");
const { listFavorites, addFavorite, removeFavorite } = require("../controllers/favorites.controller");

const router = express.Router();
router.use(authenticateToken);
router.get("/", listFavorites);
router.post("/:locationId", addFavorite);
router.delete("/:locationId", removeFavorite);

module.exports = router;
