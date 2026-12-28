import net from 'node:net';
import tls from 'node:tls';

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

export interface SmtpSendParams {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function extractEmailAddress(headerOrAddress: string): string {
  const match = headerOrAddress.match(/<([^>]+)>/);
  const raw = (match?.[1] ?? headerOrAddress).trim();
  return sanitizeHeaderValue(raw);
}

function encodeMimeSubject(subject: string): string {
  const clean = sanitizeHeaderValue(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function wrapBase64(input: string): string {
  const b64 = Buffer.from(input, 'utf8').toString('base64');
  return b64.replace(/.{1,76}/g, '$&\r\n').trimEnd();
}

export function buildMimeMessage(params: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
}): string {
  const boundary = `pranora_bnd_${Date.now().toString(16)}_${Math.random().toString(16).slice(2)}`;
  const headers = [
    `From: ${sanitizeHeaderValue(params.from)}`,
    `To: ${sanitizeHeaderValue(params.to)}`,
    `Subject: ${encodeMimeSubject(params.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
  ];

  if (params.html) {
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    return [
      headers.join('\r\n'),
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(params.text),
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64(params.html),
      `--${boundary}--`,
      '',
    ].join('\r\n');
  }

  headers.push('Content-Type: text/plain; charset=UTF-8');
  headers.push('Content-Transfer-Encoding: base64');
  return `${headers.join('\r\n')}\r\n\r\n${wrapBase64(params.text)}\r\n`;
}

export function readSmtpConfigFromEnv(): SmtpConfig | null {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) {
    return null;
  }

  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT?.trim() || '465');
  const from = process.env.EMAIL_FROM?.trim() || `Pranora <${user}>`;

  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    user,
    pass,
    from,
  };
}

class SmtpSocketSession {
  private socket: net.Socket | tls.TLSSocket;
  private buffer = '';
  private waiters: Array<{
    resolve: (reply: { code: number; lines: string[] }) => void;
    reject: (err: Error) => void;
  }> = [];

  constructor(socket: net.Socket | tls.TLSSocket) {
    this.socket = socket;
    this.bindSocket(socket);
  }

  private bindSocket(sock: net.Socket | tls.TLSSocket) {
    sock.setEncoding('utf8');
    sock.on('data', (chunk: string) => {
      this.buffer += chunk;
      this.drainBuffer();
    });
    sock.on('error', (err) => {
      while (this.waiters.length > 0) {
        this.waiters.shift()!.reject(err);
      }
    });
    sock.on('close', () => {
      while (this.waiters.length > 0) {
        this.waiters.shift()!.reject(new Error('SMTP connection closed unexpectedly'));
      }
    });
  }

  private drainBuffer() {
    if (this.waiters.length === 0) return;

    const lines = this.buffer.split(/\r?\n/);
    // Keep partial trailing line in buffer
    const remainder = lines.pop() ?? '';
    const collected: string[] = [];

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!line) continue;
      collected.push(line);
      // Final line of SMTP reply has space at index 3: "250 OK"
      if (/^\d{3}\s/.test(line)) {
        const code = Number(line.slice(0, 3));
        const unconsumed = lines.slice(i + 1).join('\r\n');
        this.buffer = unconsumed ? `${unconsumed}\r\n${remainder}` : remainder;
        const waiter = this.waiters.shift();
        waiter?.resolve({ code, lines: collected });
        return;
      }
    }
  }

  nextReply(): Promise<{ code: number; lines: string[] }> {
    return new Promise((resolve, reject) => {
      this.waiters.push({ resolve, reject });
      this.drainBuffer();
    });
  }

  /** `label` names the step in errors. Give one when `cmd` is a secret, because errors are logged. */
  async command(
    cmd: string,
    expectedCodes: number[],
    label = cmd.split(' ')[0]
  ): Promise<{ code: number; lines: string[] }> {
    const replyPromise = this.nextReply();
    this.socket.write(`${cmd}\r\n`);
    const reply = await replyPromise;
    if (!expectedCodes.includes(reply.code)) {
      throw new Error(`SMTP error for "${label}": ${reply.lines.join(' | ')}`);
    }
    return reply;
  }

  async upgradeToTls(host: string): Promise<void> {
    this.socket.removeAllListeners('data');
    this.socket.removeAllListeners('error');
    this.socket.removeAllListeners('close');

    await new Promise<void>((resolve, reject) => {
      const tlsSock = tls.connect(
        { socket: this.socket, servername: host },
        () => resolve()
      );
      tlsSock.once('error', reject);
      this.socket = tlsSock;
      this.bindSocket(tlsSock);
    });
  }

  async writeDataBody(mimeMessage: string): Promise<void> {
    const replyPromise = this.nextReply();
    // Dot-stuff lines starting with '.' per RFC 5321
    const stuffed = mimeMessage.replace(/(^|\r\n)\./g, '$1..');
    this.socket.write(`${stuffed}\r\n.\r\n`);
    const reply = await replyPromise;
    if (reply.code !== 250) {
      throw new Error(`SMTP DATA rejected: ${reply.lines.join(' | ')}`);
    }
  }

  close(): void {
    this.socket.end();
  }
}

export async function sendMailViaSmtp(
  config: SmtpConfig,
  params: SmtpSendParams
): Promise<void> {
  const useImplicitTls = config.port === 465;

  const rawSocket = await new Promise<net.Socket | tls.TLSSocket>((resolve, reject) => {
    const sock = useImplicitTls
      ? tls.connect({ host: config.host, port: config.port, servername: config.host })
      : net.connect({ host: config.host, port: config.port });

    const onError = (err: Error) => {
      sock.destroy();
      reject(err);
    };

    sock.once('error', onError);
    sock.once(useImplicitTls ? 'secureConnect' : 'connect', () => {
      sock.removeListener('error', onError);
      sock.setTimeout(15000, () => {
        sock.destroy(new Error('SMTP connection timed out'));
      });
      resolve(sock);
    });
  });

  const session = new SmtpSocketSession(rawSocket);

  try {
    const greeting = await session.nextReply();
    if (greeting.code !== 220) {
      throw new Error(`Unexpected SMTP greeting: ${greeting.lines.join(' | ')}`);
    }

    await session.command('EHLO localhost', [250]);

    if (!useImplicitTls) {
      await session.command('STARTTLS', [220]);
      await session.upgradeToTls(config.host);
      await session.command('EHLO localhost', [250]);
    }

    await session.command('AUTH LOGIN', [334]);
    await session.command(Buffer.from(config.user, 'utf8').toString('base64'), [334], 'AUTH user');
    await session.command(Buffer.from(config.pass, 'utf8').toString('base64'), [235], 'AUTH password');

    const fromAddr = extractEmailAddress(config.from);
    const toAddr = extractEmailAddress(params.to);

    await session.command(`MAIL FROM:<${fromAddr}>`, [250]);
    await session.command(`RCPT TO:<${toAddr}>`, [250, 251]);
    await session.command('DATA', [354]);

    const mime = buildMimeMessage({
      from: config.from,
      to: toAddr,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });
    await session.writeDataBody(mime);

    await session.command('QUIT', [221]).catch(() => {});
  } finally {
    session.close();
  }
}
