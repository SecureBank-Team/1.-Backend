// Delivery seam for password reset tokens.
//
// The token is deliberately never logged and never returned in an HTTP response:
// either would turn the reset endpoint into an account takeover path. The same
// rule applies to the provider: only the HTTP status is logged, never the request
// body and never the response body, because either can echo the token back.
//
// Delivery uses the fetch that ships with Node, so no transport package and no
// lockfile change is needed. Set PASSWORD_RESET_DELIVERY_URL to an endpoint that
// accepts a JSON POST and PASSWORD_RESET_DELIVERY_API_KEY to the bearer token it
// expects. Set PASSWORD_RESET_URL to the page that renders the reset form; the
// token is appended to it as the `token` query parameter.
const DELIVERY_TIMEOUT_MS = 10000;

const readSetting = (name) => {
    const value = process.env[name];

    return typeof value === "string" && value.trim() ? value.trim() : null;
};

// Returns null rather than throwing: a missing or malformed reset page is a
// configuration problem, and the token still has to leave the process.
const buildResetUrl = (token) => {
    const base = readSetting("PASSWORD_RESET_URL");

    if (!base) return null;

    try {
        const url = new URL(base);
        url.searchParams.set("token", token);
        return url.toString();
    } catch {
        console.error("PASSWORD_RESET_URL is not a valid URL; sending the token without a reset link.");
        return null;
    }
};

const deliverPasswordResetToken = async ({ user, token, expiresAt }) => {
    const endpoint = readSetting("PASSWORD_RESET_DELIVERY_URL");
    const apiKey = readSetting("PASSWORD_RESET_DELIVERY_API_KEY");
    const userId = Number(user?.UserID) || "unknown";

    if (!endpoint || !apiKey) {
        console.error(
            "Password reset token generated for user",
            userId,
            "but no delivery channel is configured; set PASSWORD_RESET_DELIVERY_URL and PASSWORD_RESET_DELIVERY_API_KEY."
        );

        return { delivered: false };
    }

    const payload = {
        template: "password_reset",
        to: user?.Email ?? null,
        token,
        expiresAt: expiresAt instanceof Date ? expiresAt.toISOString() : null,
        resetUrl: buildResetUrl(token)
    };

    try {
        const response = await globalThis.fetch(endpoint, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${apiKey}`
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS)
        });

        if (!response.ok) {
            console.error(
                "Password reset delivery failed for user",
                userId,
                "with HTTP status",
                Number(response.status) || "unknown"
            );

            return { delivered: false };
        }

        return { delivered: true };
    } catch (error) {
        // Only the error class is logged. A fetch error can carry the request URL,
        // and the token travels in the body, so the body is never logged.
        console.error(
            "Password reset delivery failed for user",
            userId,
            "with error",
            error?.name || "unknown"
        );

        return { delivered: false };
    }
};

module.exports = {
    deliverPasswordResetToken
};
