const GUERRILLA_API_URL = 'https://api.guerrillamail.com/ajax.php';

export interface GuerrillaInbox {
  email: string;
  sidToken: string;
  alias: string;
}

export interface GuerrillaMailSummary {
  mail_id: string | number;
  mail_from: string;
  mail_subject: string;
  mail_excerpt: string;
  mail_timestamp: string | number;
  mail_read: string | number;
}

export interface GuerrillaMailDetail extends GuerrillaMailSummary {
  mail_body: string;
}

/**
 * Creates a fresh temporary Guerrilla Mail inbox and returns the email address and session token.
 */
export async function createGuerrillaInbox(): Promise<GuerrillaInbox> {
  const res = await fetch(`${GUERRILLA_API_URL}?f=get_email_address`, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Guerrilla Mail get_email_address failed with status ${res.status}`);
  }

  const data = (await res.json()) as {
    email_addr?: string;
    sid_token?: string;
    alias?: string;
  };

  if (!data.email_addr || !data.sid_token) {
    throw new Error(`Unexpected Guerrilla Mail response: ${JSON.stringify(data)}`);
  }

  return {
    email: data.email_addr,
    sidToken: data.sid_token,
    alias: data.alias || '',
  };
}

/**
 * Attaches to an existing Guerrilla Mail inbox by email address and returns a fresh sidToken.
 */
export async function attachGuerrillaInbox(email: string): Promise<GuerrillaInbox> {
  const emailUser = email.split('@')[0];
  const url = `${GUERRILLA_API_URL}?f=set_email_user&email_user=${encodeURIComponent(emailUser)}&lang=en`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Guerrilla Mail set_email_user failed with status ${res.status}`);
  }

  const data = (await res.json()) as {
    email_addr?: string;
    sid_token?: string;
    alias?: string;
  };

  if (!data.email_addr || !data.sid_token) {
    throw new Error(`Unexpected Guerrilla Mail set_email_user response: ${JSON.stringify(data)}`);
  }

  return {
    email: data.email_addr,
    sidToken: data.sid_token,
    alias: data.alias || '',
  };
}

/**
 * Checks the Guerrilla Mail inbox and returns messages, excluding Guerrilla Mail's built-in welcome email.
 */
export async function checkGuerrillaInbox(sidToken: string): Promise<GuerrillaMailSummary[]> {
  const url = `${GUERRILLA_API_URL}?f=check_email&seq=0&sid_token=${encodeURIComponent(sidToken)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Guerrilla Mail check_email failed with status ${res.status}`);
  }

  const data = (await res.json()) as { list?: GuerrillaMailSummary[] };
  const list = data.list || [];

  return list.filter(
    (msg) =>
      String(msg.mail_id) !== '1' &&
      msg.mail_from.toLowerCase() !== 'no-reply@guerrillamail.com'
  );
}

/**
 * Fetches the full content of a specific Guerrilla Mail message.
 */
export async function fetchGuerrillaEmail(
  sidToken: string,
  mailId: string | number
): Promise<GuerrillaMailDetail> {
  const url = `${GUERRILLA_API_URL}?f=fetch_email&email_id=${encodeURIComponent(String(mailId))}&sid_token=${encodeURIComponent(sidToken)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new Error(`Guerrilla Mail fetch_email failed with status ${res.status}`);
  }

  return (await res.json()) as GuerrillaMailDetail;
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Polls the Guerrilla Mail inbox until an email containing a 6-digit OTP arrives.
 */
export async function waitForOtpFromGuerrillaMail(
  sidToken: string,
  options: { timeoutMs?: number; pollIntervalMs?: number; excludeMailIds?: Set<string> } = {}
): Promise<{ otp: string; mailId: string }> {
  const timeoutMs = options.timeoutMs ?? 60000;
  const pollIntervalMs = options.pollIntervalMs ?? 3000;
  const excludeMailIds = options.excludeMailIds ?? new Set<string>();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const messages = await checkGuerrillaInbox(sidToken);

    for (const msg of messages) {
      const idStr = String(msg.mail_id);
      if (excludeMailIds.has(idStr)) continue;

      const detail = await fetchGuerrillaEmail(sidToken, msg.mail_id);
      const plainText = stripHtml(`${detail.mail_subject || ''} ${detail.mail_body || detail.mail_excerpt || ''}`);
      const match = plainText.match(/\b(\d{6})\b/);
      if (match) {
        return { otp: match[1], mailId: idStr };
      }
    }

    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  throw new Error(`Timed out after ${timeoutMs}ms waiting for a 6-digit OTP email in Guerrilla Mail.`);
}

/**
 * Polls the Guerrilla Mail inbox until an email containing a verification link arrives.
 */
export async function waitForVerificationLinkFromGuerrillaMail(
  sidToken: string,
  options: { timeoutMs?: number; pollIntervalMs?: number; urlPattern?: RegExp } = {}
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? 60000;
  const pollIntervalMs = options.pollIntervalMs ?? 3000;
  const urlPattern = options.urlPattern ?? /https?:\/\/[^\s"'<>]+/i;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const messages = await checkGuerrillaInbox(sidToken);

    for (const msg of messages) {
      const detail = await fetchGuerrillaEmail(sidToken, msg.mail_id);
      const body = detail.mail_body || detail.mail_excerpt || '';
      const match = body.match(urlPattern);
      if (match) {
        return match[0];
      }
    }

    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  throw new Error(`Timed out after ${timeoutMs}ms waiting for a verification link email in Guerrilla Mail.`);
}
