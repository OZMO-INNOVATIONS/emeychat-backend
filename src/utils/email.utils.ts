import nodemailer, { Transporter } from 'nodemailer';

/**
 * Production Email Service & OTP Dispatcher for EmyChat.
 * Prioritizes HTTPS (443) APIs (Brevo / Resend) so Render Free Tier works reliably,
 * with SMTP (nodemailer) for local/VPS environments and a clean console fallback.
 */

export interface EmailOptions {
    to: string;
    subject: string;
    html: string;
    text: string;
}

let cachedTransporter: Transporter | null = null;
let cachedSmtpKey: string | null = null;

function parseFromAddress(rawFrom?: string): { name: string; email: string } {
    const fallbackEmail =
        process.env.SMTP_USER?.trim() || 'support@emychat.com';
    const value = rawFrom?.trim();
    if (!value) {
        return { name: 'EmyChat', email: fallbackEmail };
    }
    const match = value.match(/^(.*)<([^>]+)>$/);
    if (match) {
        return {
            name: match[1].trim().replace(/^"|"$/g, '') || 'EmyChat',
            email: match[2].trim(),
        };
    }
    return { name: 'EmyChat', email: value };
}

function getSmtpTransporter(): Transporter | null {
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    if (!user || !pass) return null;

    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT || 465);
    const secure = process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE === 'true'
        : port === 465;

    const key = `${host}:${port}:${secure}:${user}`;
    if (cachedTransporter && cachedSmtpKey === key) {
        return cachedTransporter;
    }

    cachedTransporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
    });
    cachedSmtpKey = key;
    return cachedTransporter;
}

export async function sendEmail(options: EmailOptions): Promise<boolean> {
    const { to, subject, text, html } = options;

    // 1. Brevo HTTP API over HTTPS (443) — works on Render Free Tier, sends to any email
    const brevoApiKey = process.env.BREVO_API_KEY?.trim();
    if (brevoApiKey) {
        try {
            const sender = parseFromAddress(process.env.EMAIL_FROM);
            const res = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'api-key': brevoApiKey,
                    Accept: 'application/json',
                },
                body: JSON.stringify({
                    sender: { name: sender.name, email: sender.email },
                    to: [{ email: to }],
                    subject,
                    htmlContent: html,
                    textContent: text,
                }),
            });

            if (res.ok) {
                console.log(`[EMAIL DISPATCH] Sent successfully via Brevo to ${to}`);
                return true;
            }
            const errBody = await res.text();
            console.error(`[EMAIL DISPATCH] Brevo error (${res.status}):`, errBody);
        } catch (err) {
            console.error('[EMAIL DISPATCH] Brevo request error:', err);
        }
    }

    // 2. Resend HTTP API over HTTPS (443)
    const resendApiKey = process.env.RESEND_API_KEY?.trim();
    if (resendApiKey) {
        try {
            const res = await fetch('https://api.resend.com/emails', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${resendApiKey}`,
                },
                body: JSON.stringify({
                    from: process.env.EMAIL_FROM || 'EmyChat <onboarding@resend.dev>',
                    to: [to],
                    subject,
                    html,
                    text,
                }),
            });

            if (res.ok) {
                console.log(`[EMAIL DISPATCH] Sent successfully via Resend to ${to}`);
                return true;
            }
            const errBody = await res.text();
            console.error(`[EMAIL DISPATCH] Resend error (${res.status}):`, errBody);
        } catch (err) {
            console.error('[EMAIL DISPATCH] Resend request error:', err);
        }
    }

    // 3. SMTP (works locally or on non-SMTP-blocked hosts)
    const transporter = getSmtpTransporter();
    if (transporter) {
        try {
            const fromAddress =
                process.env.EMAIL_FROM?.trim() ||
                `EmyChat <${process.env.SMTP_USER?.trim()}>`;
            await transporter.sendMail({
                from: fromAddress,
                to,
                subject,
                text,
                html,
            });
            console.log(`[EMAIL DISPATCH] Sent via SMTP to ${to}`);
            return true;
        } catch (err) {
            console.error('[EMAIL DISPATCH] SMTP error:', err);
        }
    }

    // 4. Default development & server log fallback
    console.log('\n================================================================');
    console.log(`[EMAIL DISPATCH] To: ${to}`);
    console.log(`[EMAIL DISPATCH] Subject: ${subject}`);
    console.log('----------------------------------------------------------------');
    console.log(text.trim());
    console.log('================================================================\n');

    return true;
}

export async function sendEmailVerificationOtp(email: string, otp: string): Promise<boolean> {
    const subject = `Your EmyChat Verification Code: ${otp}`;
    const text = `
Welcome to EmyChat!

Here is your 4-digit verification code to activate your account:

        [ ${otp} ]

This code will expire in 15 minutes.
If you did not request this, please ignore this email.
`;

    const html = `
<div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
    <h2 style="color: #0f172a; margin-top: 0;">Welcome to EmyChat!</h2>
    <p style="color: #475569; font-size: 15px;">Please verify your email address to activate your account and access your automated messaging workspace.</p>
    <div style="text-align: center; margin: 24px 0;">
        <span style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #2563eb; background: #eff6ff; padding: 12px 24px; border-radius: 8px; border: 1px solid #bfdbfe;">${otp}</span>
    </div>
    <p style="color: #64748b; font-size: 13px;">This code will expire in 15 minutes.</p>
    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
    <p style="color: #94a3b8; font-size: 12px;">If you didn't create an EmyChat account, you can safely ignore this message.</p>
</div>
`;

    return sendEmail({ to: email, subject, text, html });
}

export async function sendPasswordResetOtp(email: string, otp: string): Promise<boolean> {
    const subject = `Your EmyChat Password Reset Code: ${otp}`;
    const text = `
You requested a password reset for your EmyChat account.

Here is your 4-digit verification code:

        [ ${otp} ]

This code will expire in 15 minutes.
If you did not request a password reset, please secure your account immediately.
`;

    const html = `
<div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
    <h2 style="color: #0f172a; margin-top: 0;">Password Reset Request</h2>
    <p style="color: #475569; font-size: 15px;">Use the verification code below to reset the password for your EmyChat workspace.</p>
    <div style="text-align: center; margin: 24px 0;">
        <span style="display: inline-block; font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #2563eb; background: #eff6ff; padding: 12px 24px; border-radius: 8px; border: 1px solid #bfdbfe;">${otp}</span>
    </div>
    <p style="color: #64748b; font-size: 13px;">This code will expire in 15 minutes.</p>
    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
    <p style="color: #94a3b8; font-size: 12px;">If you did not request a password reset, please ignore this email.</p>
</div>
`;

    return sendEmail({ to: email, subject, text, html });
}
