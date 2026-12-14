
const notificationsRepository = require("./notifications.repository");
const { isAdmin, getRoleKey } = require("../roles/authorization.policy");
const { ROLE_KEYS } = require("../roles/role-keys");

const assertNotificationAccess = (user) => {
    if (!isAdmin(user) && getRoleKey(user) !== ROLE_KEYS.CUSTOMER) {
        const error = new Error("You are not allowed to access notifications");
        error.statusCode = 403;
        throw error;
    }
};

// =====================================
// Validate User ID
// =====================================
const validateUserId = (user) => {
    const userId = Number(user?.UserID);

    if (!Number.isSafeInteger(userId) || userId <= 0) {
        const error = new Error("Invalid authenticated user");
        error.statusCode = 401;
        throw error;
    }

    return userId;
};

// =====================================
// Validate Notification ID
// =====================================
const validateNotificationId = (id) => {
    if (!/^\d+$/.test(String(id))) {
        const error = new Error("Invalid notification ID");
        error.statusCode = 400;
        throw error;
    }

    try {
        const notificationId = BigInt(id);

        if (notificationId <= 0n) {
            throw new Error();
        }

        return notificationId;
    } catch {
        const error = new Error("Invalid notification ID");
        error.statusCode = 400;
        throw error;
    }
};

// =====================================
// Get All Notifications
// =====================================
const getAllNotifications = async (user, query) => {
    assertNotificationAccess(user);
    const userId = validateUserId(user);

    const page = Number(query.page || 1);
    const limit = Number(query.limit || 20);

    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(limit) ||
        limit < 1 ||
        limit > 100
    ) {
        const error = new Error(
            "Page must be positive and limit must be between 1 and 100"
        );
        error.statusCode = 400;
        throw error;
    }

    const result = await notificationsRepository.findAllNotifications(
        userId,
        (page - 1) * limit,
        limit
    );

    return {
        notifications: result.notifications,
        pagination: {
            total: result.total,
            page,
            limit,
            totalPages: Math.ceil(result.total / limit)
        }
    };
};

// =====================================
// Get Notification By ID
// =====================================
const getNotificationById = async (id, user) => {
    assertNotificationAccess(user);
    const userId = validateUserId(user);
    const notificationId = validateNotificationId(id);

    const notification =
        await notificationsRepository.findNotificationById(
            notificationId,
            userId
        );

    if (!notification) {
        const error = new Error("Notification not found");
        error.statusCode = 404;
        throw error;
    }

    return notification;
};

// =====================================
// Mark Notification As Read
// =====================================
const markNotificationAsRead = async (id, user) => {
    assertNotificationAccess(user);
    const userId = validateUserId(user);
    const notificationId = validateNotificationId(id);

    const notification =
        await notificationsRepository.findNotificationById(
            notificationId,
            userId
        );

    if (!notification) {
        const error = new Error("Notification not found");
        error.statusCode = 404;
        throw error;
    }

    if (notification.IsRead) {
        return notification;
    }

    await notificationsRepository.markAsRead(
        notificationId,
        userId
    );

    return await notificationsRepository.findNotificationById(
        notificationId,
        userId
    );
};

// =====================================
// Mark All Notifications As Read
// =====================================
const markAllNotificationsAsRead = async (user) => {
    assertNotificationAccess(user);
    const userId = validateUserId(user);

    const result = await notificationsRepository.markAllAsRead(userId);

    return {
        updatedCount: result.count
    };
};

// =====================================
// Create Notification
// Internal Use Only
// =====================================
const createNotification = async ({
    userId,
    title,
    message,
    notificationType
}) => {
    try {
        if (!Number.isSafeInteger(userId) || userId <= 0) {
            throw new Error("Invalid UserID");
        }

        if (
            typeof title !== "string" ||
            !title.trim() ||
            title.trim().length > 100
        ) {
            throw new Error("Invalid notification title");
        }

        if (
            typeof message !== "string" ||
            !message.trim() ||
            message.trim().length > 500
        ) {
            throw new Error("Invalid notification message");
        }

        if (
            typeof notificationType !== "string" ||
            !notificationType.trim() ||
            notificationType.trim().length > 50
        ) {
            throw new Error("Invalid notification type");
        }

        return await notificationsRepository.createNotification({
            UserID: userId,
            Title: title.trim(),
            Message: message.trim(),
            NotificationType: notificationType.trim()
        });

    } catch (error) {
        console.error("Create Notification Error:", error.message);
        return null;
    }
};

module.exports = {
    getAllNotifications,
    getNotificationById,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    createNotification
};
