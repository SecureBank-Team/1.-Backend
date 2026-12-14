
const express = require("express");
const router = express.Router();

const notificationsController = require("./notifications.controller");
const { authenticateToken } = require("../auth/auth.middleware");
const { isAdmin, getRoleKey } = require("../roles/authorization.policy");
const { ROLE_KEYS } = require("../roles/role-keys");

const authorizeOwnNotifications = (req, res, next) => {
    const roleKey = getRoleKey(req.user);
    if (isAdmin(req.user) || roleKey === ROLE_KEYS.CUSTOMER) return next();
    return res.status(403).json({
        success: false,
        message: "You are not allowed to access notifications"
    });
};

// Every route is authenticated, and only Admin/Customer can access their own inbox.
router.use(authenticateToken, authorizeOwnNotifications);

// Get all notifications belonging to the logged-in user
router.get("/", notificationsController.getAllNotifications);

// Mark all notifications as read
router.patch("/read-all", notificationsController.markAllNotificationsAsRead);

// Get one notification
router.get("/:id", notificationsController.getNotificationById);

// Mark one notification as read
router.patch("/:id/read", notificationsController.markNotificationAsRead);

module.exports = router;
