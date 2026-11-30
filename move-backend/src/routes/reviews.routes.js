const express = require("express");
const authenticateToken = require("../middleware/auth.middleware");
const { listReviews, saveReview, deleteReview } = require("../controllers/reviews.controller");

const router = express.Router();
router.get("/locations/:locationId/reviews", listReviews);
router.put("/locations/:locationId/reviews", authenticateToken, saveReview);
router.delete("/reviews/:reviewId", authenticateToken, deleteReview);

module.exports = router;
