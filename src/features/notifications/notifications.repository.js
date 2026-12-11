
const prisma = require("../../../config/prisma");

// =====================================
// Get User Notifications
// =====================================
const findAllNotifications = async (userId, skip, take) => {
    const [notifications, total] = await Promise.all([
        prisma.notifications.findMany({
            where: { UserID: userId },
            orderBy: { CreatedAt: "desc" },
            skip,
            take
        }),

        prisma.notifications.count({
            where: { UserID: userId }
        })
    ]);

    return { notifications, total };
};

// =====================================
// Get Notification By ID
// =====================================
const findNotificationById = async (id, userId) => {
    return await prisma.notifications.findFirst({
        where: {
            NotificationID: id,
            UserID: userId
        }
    });
};

// =====================================
// Create Notification
// Internal Use Only
// =====================================
const createNotification = async (data) => {
    return await prisma.notifications.create({
        data
    });
};

// =====================================
// Mark One Notification As Read
// =====================================
const markAsRead = async (id, userId) => {
    return await prisma.notifications.updateMany({
        where: {
            NotificationID: id,
            UserID: userId,
            IsRead: false
        },
        data: {
            IsRead: true
        }
    });
};

// =====================================
// Mark All Notifications As Read
// =====================================
const markAllAsRead = async (userId) => {
    return await prisma.notifications.updateMany({
        where: {
            UserID: userId,
            IsRead: false
        },
        data: {
            IsRead: true
        }
    });
};

module.exports = {
    findAllNotifications,
    findNotificationById,
    createNotification,
    markAsRead,
    markAllAsRead
};
