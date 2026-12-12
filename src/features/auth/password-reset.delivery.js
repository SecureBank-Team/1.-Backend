// Delivery seam for password reset tokens.
//
// This repository has no mail transport, so nothing is sent yet. Replace the body
// with the real transport (mail provider, queue, notification service) before
// enabling the reset endpoint in production.
//
// The token is deliberately never logged and never returned in an HTTP response:
// either would turn the reset endpoint into an account takeover path.
const deliverPasswordResetToken = async ({ user, token }) => {
    console.error(
        "Password reset token generated for user",
        Number(user?.UserID) || "unknown",
        "but no delivery channel is configured; wire deliverPasswordResetToken to a mail transport."
    );

    return { delivered: false };
};

module.exports = {
    deliverPasswordResetToken
};
