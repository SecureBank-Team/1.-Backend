const { canAccess, isAdmin } = require("./authorization.policy");

const authorizeOperation = ({ operation, action, permission } = {}) =>
    (req, res, next) => {
        if (!req.user || !Number.isSafeInteger(req.user.UserID) || !req.user.roleKey) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        const allowed = canAccess(req.user, {
            operation,
            action,
            permission,
            ownerUserId: req.user.UserID
        });
        if (!allowed) {
            return res.status(403).json({ success: false, message: "You do not have permission to perform this action" });
        }
        return next();
    };

const authorizeAdmin = () => (req, res, next) => {
    if (!req.user || !Number.isSafeInteger(req.user.UserID) || !isAdmin(req.user)) {
        return res.status(403).json({ success: false, message: "Admin access is required" });
    }
    return next();
};

const denyRoleMutation = (_req, res) => res.status(403).json({
    success: false,
    message: "Role management is read-only"
});

module.exports = { authorizeOperation, authorizeAdmin, denyRoleMutation };
