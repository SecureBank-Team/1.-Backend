
const prisma = require("../../../config/prisma");

// =====================================
// Check User Permission
// =====================================
const authorizePermission = (permissionName) => {

    return async (req, res, next) => {
        try {

            // Validate required permission
            if (
                typeof permissionName !== "string" ||
                !permissionName.trim()
            ) {
                return res.status(500).json({
                    success: false,
                    message: "Invalid permission configuration"
                });
            }

            // Check authentication
            if (!req.user || !req.user.UserID) {
                return res.status(401).json({
                    success: false,
                    message: "Authentication required"
                });
            }

            // Get current user and assigned permissions
            const user = await prisma.users.findUnique({
                where: {
                    UserID: req.user.UserID
                },
                select: {
                    UserID: true,
                    IsActive: true,
                    Roles: {
                        select: {
                            RolePermissions: {
                                select: {
                                    Permissions: {
                                        select: {
                                            PermissionName: true
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            });

            // Check user availability
            if (!user || !user.IsActive) {
                return res.status(403).json({
                    success: false,
                    message: "Account is inactive or unavailable"
                });
            }

            // Check assigned role
            if (!user.Roles) {
                return res.status(403).json({
                    success: false,
                    message: "User role is unavailable"
                });
            }

            // Get permission names
            const permissions = user.Roles.RolePermissions
                .map((item) => item.Permissions?.PermissionName)
                .filter(Boolean);

            // Check required permission
            if (!permissions.includes(permissionName)) {
                return res.status(403).json({
                    success: false,
                    message: "You do not have permission to perform this action"
                });
            }

            // Allow access
            return next();

        } catch (error) {
            console.error("Permission Error:", error.message);

            return res.status(500).json({
                success: false,
                message: "Authorization failed"
            });
        }
    };
};

// =====================================
// Export Middleware
// =====================================
module.exports = {
    authorizePermission
};
