
const express = require("express");
const router = express.Router();

const notificationsController = require("./notifications.controller");
const { authenticateToken } = require("../auth/auth.middleware");
const { authorizeAdmin } = require("../roles/roles.middleware");

// All notification routes require authentication
router.use(authenticateToken);
router.use(authorizeAdmin());

// Get all notifications belonging to the logged-in user
router.get("/", notificationsController.getAllNotifications);

// Mark all notifications as read
router.patch("/read-all", notificationsController.markAllNotificationsAsRead);

// Get one notification
router.get("/:id", notificationsController.getNotificationById);

// Mark one notification as read
router.patch("/:id/read", notificationsController.markNotificationAsRead);

module.exports = router;
