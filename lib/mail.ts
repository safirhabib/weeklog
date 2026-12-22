import { access } from "node:fs/promises";
import { spawn } from "node:child_process";
import nodemailer from "nodemailer";

const SENDMAIL_PATH = "/usr/sbin/sendmail";

export type OutgoingMail = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

function smtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_FROM?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
}

async function sendmailAvailable(): Promise<boolean> {
  try {
    await access(SENDMAIL_PATH);
    return true;
  } catch {
    return false;
  }
}

export async function mailStatus(): Promise<{ configured: boolean; detail: string }> {
  if (smtpConfigured()) {
    return { configured: true, detail: "Reports are sent through the configured SMTP server." };
  }
  if (await sendmailAvailable()) {
    return { configured: true, detail: "Reports are sent through the homelab mail program." };
  }
  return {
    configured: false,
    detail:
      "Mail is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM, then restart Weeklog.",
  };
}

function fromAddress(): string {
  return process.env.SMTP_FROM?.trim() || "weeklog@localhost";
}

async function sendWithSmtp(message: OutgoingMail): Promise<void> {
  const port = Number(process.env.SMTP_PORT?.trim() || "587");
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER!.trim(),
      pass: process.env.SMTP_PASS!.trim(),
    },
  });
  await transporter.sendMail({
    from: fromAddress(),
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

function sendWithSendmail(message: OutgoingMail): Promise<void> {
  const payload = [
    `From: ${fromAddress()}`,
    `To: ${message.to}`,
    `Subject: ${message.subject}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    message.text,
    "",
  ].join("\n");

  return new Promise((resolve, reject) => {
    const child = spawn(SENDMAIL_PATH, ["-t", "-i"], { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `sendmail exited with ${code}`));
    });
    child.stdin.end(payload);
  });
}

export async function sendMail(message: OutgoingMail): Promise<void> {
  if (smtpConfigured()) {
    await sendWithSmtp(message);
    return;
  }
  if (await sendmailAvailable()) {
    await sendWithSendmail(message);
    return;
  }
  throw new Error(
    "Mail is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM, then restart Weeklog.",
  );
}
