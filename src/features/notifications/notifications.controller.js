
const notificationsService = require("./notifications.service");
const { serializeData } = require("../../utils/serialize");

// =====================================
// Handle Errors
// =====================================
const handleError = (res, error) => {
    console.error("Notifications Error:", error.message);

    res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
            ? error.message
            : "Internal server error"
    });
};

// =====================================
// Get All Notifications
// =====================================
const getAllNotifications = async (req, res) => {
    try {
        const result = await notificationsService.getAllNotifications(
            req.user,
            req.query
        );

        res.status(200).json({
            success: true,
            ...serializeData(result)
        });
    } catch (error) {
        handleError(res, error);
    }
};

// =====================================
// Get Notification By ID
// =====================================
const getNotificationById = async (req, res) => {
    try {
        const notification =
            await notificationsService.getNotificationById(
                req.params.id,
                req.user
            );

        res.status(200).json({
            success: true,
            notification: serializeData(notification)
        });
    } catch (error) {
        handleError(res, error);
    }
};

// =====================================
// Mark One Notification As Read
// =====================================
const markNotificationAsRead = async (req, res) => {
    try {
        const notification =
            await notificationsService.markNotificationAsRead(
                req.params.id,
                req.user
            );

        res.status(200).json({
            success: true,
            message: "Notification marked as read",
            notification: serializeData(notification)
        });
    } catch (error) {
        handleError(res, error);
    }
};

// =====================================
// Mark All Notifications As Read
// =====================================
const markAllNotificationsAsRead = async (req, res) => {
    try {
        const result =
            await notificationsService.markAllNotificationsAsRead(req.user);

        res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            updatedCount: result.updatedCount
        });
    } catch (error) {
        handleError(res, error);
    }
};

module.exports = {
    getAllNotifications,
    getNotificationById,
    markNotificationAsRead,
    markAllNotificationsAsRead
};
