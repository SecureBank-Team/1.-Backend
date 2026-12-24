const escapeHtml = (value = "") =>
    String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);

const sendPasswordResetEmail = async ({
    email,
    fullName,
    token,
    expiresAt
}) => {
    const apiKey = process.env.BREVO_API_KEY;
    const senderEmail = process.env.BREVO_SENDER_EMAIL;
    const senderName = process.env.BREVO_SENDER_NAME || "SecureBank";
    const resetUrl = process.env.PASSWORD_RESET_URL;

    if (!apiKey || !senderEmail || !resetUrl) {
        throw new Error("Brevo email configuration is incomplete");
    }

    if (!email || !token || !expiresAt) {
        throw new Error("Password reset email data is incomplete");
    }

    let url;

    try {
        url = new URL(resetUrl);
    } catch {
        throw new Error("Invalid password reset URL");
    }

    if (
        url.protocol !== "https:" ||
        url.username ||
        url.password
    ) {
        throw new Error("Password reset URL must use HTTPS");
    }

    url.searchParams.set("token", token);

    const safeName = escapeHtml(fullName || "Customer");
    const safeUrl = escapeHtml(url.toString());

    const formattedExpiry = escapeHtml(
        new Date(expiresAt).toLocaleString("en")
    );

    const response = await fetch(
        "https://api.brevo.com/v3/smtp/email",
        {
            method: "POST",
            headers: {
                accept: "application/json",
                "api-key": apiKey,
                "content-type": "application/json"
            },
            body: JSON.stringify({
                sender: {
                    name: senderName,
                    email: senderEmail
                },
                to: [{ email }],
                subject: "SecureBank - Password Reset",
                htmlContent: `
                    <div style="font-family: Arial, sans-serif;">
                        <h2>SecureBank Password Reset</h2>

                        <p>Hello ${safeName},</p>

                        <p>
                            We received a request to reset
                            your SecureBank password.
                        </p>

                        <a href="${safeUrl}"
                           style="padding:12px 20px;
                           background:#174ea6;
                           color:white;
                           text-decoration:none;">
                            Reset Password
                        </a>

                        <p>
                            This link expires at:
                            ${formattedExpiry}
                        </p>

                        <p>
                            If you did not request this,
                            please ignore this email.
                        </p>
                    </div>
                `
            })
        }
    );

    if (!response.ok) {
        const error = await response.text();

        console.error(
            "Brevo API Error:",
            response.status,
            error
        );

        throw new Error("Failed to send password reset email");
    }

    return true;
};

module.exports = sendPasswordResetEmail;