import type { HaexVaultSdk } from "../client";
import type {
  FetchRange,
  ImapConfig,
  MailMessage,
  MailboxInfo,
  MailSearchCriteria,
  MailSearchResult,
  MessageEnvelope,
  OutgoingMessage,
  SmtpConfig,
} from "../types/mail";
import { HostErrorCode, type EventCallback } from "../types";
import { MAIL_COMMANDS } from "../commands/mail";
import { MAIL_EVENTS } from "../events";

/** The `details.kind` the host gives a mail call that the server refused the login for. */
export const MAIL_AUTH_REFUSED = "authRefused";

/**
 * Whether an error of a mail call is the server refusing the login (IMAP or SMTP): a wrong
 * password, an app password the provider asks for, IMAP switched off. The host answers a refused
 * login with the same `WEB` code as a lost connection or a failed TLS handshake, so it names the
 * difference in `details.kind`. A background watch on such an account ends on its own, with no event.
 *
 * ```ts
 * try {
 *   await client.mail.listMailboxesAsync(imap);
 * } catch (error) {
 *   if (isMailAuthRefused(error)) askForANewPassword();
 *   else throw error;
 * }
 * ```
 */
export function isMailAuthRefused(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, details } = error as { code?: unknown; details?: unknown };
  if (code !== HostErrorCode.WEB || typeof details !== "object" || details === null) return false;
  return (details as { kind?: unknown }).kind === MAIL_AUTH_REFUSED;
}

/**
 * Mail operations through the host vault.
 *
 * Permission model:
 *  - All IMAP operations require `mail` permission with action `fetch`
 *    on `imap.host`.
 *  - SMTP send requires `mail` permission with action `send` on `smtp.host`.
 *  - Background watching requires `mail` permission with action `poll`
 *    on the account's IMAP host.
 *  - target="gmail.com" matches "imap.gmail.com" / "smtp.gmail.com".
 *
 * Credentials live with the caller (typically loaded from
 * `client.passwords` and passed in per call). The SDK never persists
 * credentials.
 */
export class MailAPI {
  constructor(private client: HaexVaultSdk) {}

  /**
   * LIST mailboxes for an IMAP account. Pass `includeStatus=true` for
   * EXISTS/UNSEEN/UIDVALIDITY/UIDNEXT per box (one extra round-trip
   * per mailbox — fine for typical accounts, expensive for large
   * trees).
   */
  async listMailboxesAsync(
    imap: ImapConfig,
    options: {
      reference?: string;
      pattern?: string;
      includeStatus?: boolean;
    } = {},
  ): Promise<MailboxInfo[]> {
    return this.client.request<MailboxInfo[]>(MAIL_COMMANDS.listMailboxes, {
      imap,
      reference: options.reference,
      pattern: options.pattern,
      includeStatus: options.includeStatus,
    });
  }

  /** Fetch lightweight envelopes for a mailbox + range (for list views). */
  async fetchEnvelopesAsync(
    imap: ImapConfig,
    mailbox: string,
    range: FetchRange,
  ): Promise<MessageEnvelope[]> {
    return this.client.request<MessageEnvelope[]>(
      MAIL_COMMANDS.fetchEnvelopes,
      { imap, mailbox, range },
    );
  }

  /** Fetch a full message (envelope + body + attachment metadata) by UID. */
  async fetchMessageAsync(
    imap: ImapConfig,
    mailbox: string,
    uid: number,
  ): Promise<MailMessage> {
    return this.client.request<MailMessage>(MAIL_COMMANDS.fetchMessage, {
      imap,
      mailbox,
      uid,
    });
  }

  /**
   * Fetch a single attachment's raw bytes by its `partIndex` (from the
   * `attachments` array of a fetched `MailMessage`), returned as a
   * standard-alphabet base64 string. The base64 form drops straight into
   * `OutgoingAttachment.data` when forwarding, and decodes to bytes for
   * viewing or downloading.
   */
  async fetchAttachmentAsync(
    imap: ImapConfig,
    mailbox: string,
    uid: number,
    partIndex: number,
  ): Promise<string> {
    return this.client.request<string>(MAIL_COMMANDS.fetchAttachment, {
      imap,
      mailbox,
      uid,
      partIndex,
    });
  }

  /**
   * Search a whole mailbox on the server. Answers the UIDs of the newest `limit` hits (1 to 1000;
   * all that fit one answer when omitted), newest first, and the number of all hits. Fetch their
   * envelopes with `fetchEnvelopesAsync` and a `uidList` range.
   */
  async searchMessagesAsync(
    imap: ImapConfig,
    mailbox: string,
    criteria: MailSearchCriteria,
    limit?: number,
  ): Promise<MailSearchResult> {
    return this.client.request<MailSearchResult>(MAIL_COMMANDS.search, {
      imap,
      mailbox,
      criteria,
      limit,
    });
  }

  /**
   * Create a mailbox. Resolves to `false`, not an error, when it already existed. The name may
   * contain the server's hierarchy delimiter; `*` and `%` are not allowed.
   */
  async createMailboxAsync(imap: ImapConfig, mailbox: string): Promise<boolean> {
    const { created } = await this.client.request<{ created: boolean }>(
      MAIL_COMMANDS.createMailbox,
      { imap, mailbox },
    );
    return created;
  }

  /**
   * Delete a mailbox. `mailbox` is the IMAP-encoded name (modified UTF-7), like in every other
   * call. `INBOX` can be neither deleted nor renamed; the host refuses it. Whether the mailbox's
   * messages and child mailboxes go with it, and whether a missing mailbox is an error, is up to
   * the server. Needs the same `fetch` permission as the other IMAP calls.
   */
  async deleteMailboxAsync(imap: ImapConfig, mailbox: string): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.deleteMailbox, { imap, mailbox });
  }

  /**
   * Rename a mailbox from `from` to `to`, both IMAP-encoded names (modified UTF-7). `to` may
   * contain the server's hierarchy delimiter to move the mailbox in the tree; `*` and `%` are not
   * allowed. `INBOX` can be neither deleted nor renamed; the host refuses it. Whether child
   * mailboxes follow and whether an existing `to` is an error is up to the server. Needs the same
   * `fetch` permission as the other IMAP calls.
   */
  async renameMailboxAsync(imap: ImapConfig, from: string, to: string): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.renameMailbox, { imap, from, to });
  }

  /**
   * Delete messages for good: flags exactly these UIDs `\Deleted` and expunges exactly them, so
   * other messages marked `\Deleted` stay. Refused with an error on a server without UIDPLUS,
   * before anything is marked. If the expunge fails after marking, the messages stay in the
   * mailbox flagged `\Deleted` and the call rejects; do not show them as deleted. At most 1000 UIDs
   * per call. For a message that can still be recovered, use `moveMessagesAsync` into the trash
   * instead.
   */
  async deleteMessagesAsync(
    imap: ImapConfig,
    mailbox: string,
    uids: number[],
  ): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.deleteMessages, {
      imap,
      mailbox,
      uids,
    });
  }

  /**
   * Set or unset IMAP flags. Use `flags=["\\Seen"]` + `add=true` to
   * mark messages as read; `add=false` removes the flag(s).
   */
  async setFlagsAsync(
    imap: ImapConfig,
    mailbox: string,
    uids: number[],
    flags: string[],
    add: boolean,
  ): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.setFlags, {
      imap,
      mailbox,
      uids,
      flags,
      add,
    });
  }

  /** Move messages between mailboxes. Falls back to COPY+EXPUNGE on servers without MOVE. */
  async moveMessagesAsync(
    imap: ImapConfig,
    sourceMailbox: string,
    destinationMailbox: string,
    uids: number[],
  ): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.moveMessages, {
      imap,
      sourceMailbox,
      destinationMailbox,
      uids,
    });
  }

  /**
   * APPEND a base64-encoded RFC822 message into a mailbox. Combine
   * with `buildRfc822Async` to save drafts, or with the bytes returned
   * after `sendMessageAsync` to mirror the sent copy into "Sent".
   */
  async appendMessageAsync(
    imap: ImapConfig,
    mailbox: string,
    rfc822Base64: string,
    flags?: string[],
  ): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.appendMessage, {
      imap,
      mailbox,
      rfc822Base64,
      flags,
    });
  }

  /** Send a message via SMTP. Returns the assigned Message-ID (no angle brackets). */
  async sendMessageAsync(
    smtp: SmtpConfig,
    message: OutgoingMessage,
  ): Promise<string> {
    return this.client.request<string>(MAIL_COMMANDS.sendMessage, {
      smtp,
      message,
    });
  }

  /**
   * Build RFC822 bytes for a message without sending — useful for
   * drafts that get APPENDed to a "Drafts" folder. Permission-wise
   * this is a fetch operation (no SMTP host involved).
   */
  async buildRfc822Async(
    imapHost: string,
    message: OutgoingMessage,
  ): Promise<string> {
    return this.client.request<string>(MAIL_COMMANDS.buildRfc822, {
      imapHost,
      message,
    });
  }

  /**
   * Start (or replace) a background watch for `accountId`/`mailboxName`.
   * Requires `mail` permission with action `poll` on the account's IMAP
   * host (`imap.host` when passed; prompted on first call, same as
   * `fetch`/`send`).
   *
   * Pass the account's `imap` config, as for every other mail call: the host
   * keeps the credentials in memory for as long as the watch runs and never
   * stores them. Hosts that wait with IMAP IDLE are told about new mail by the
   * server; `intervalSeconds` (clamped host-side to [30, 3600]) is the polling
   * interval for servers without IDLE. Listen for results via `onNewMessages`.
   *
   * `imap` is optional for hosts that resolve the credentials themselves from
   * `accountId`; haex-vault requires it.
   */
  async startWatchingAsync(
    accountId: string,
    mailboxName: string,
    intervalSeconds: number,
    imap?: ImapConfig,
  ): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.startWatch, {
      accountId,
      mailboxName,
      intervalSeconds,
      imap,
    });
  }

  /** Stop a background watch previously started with `startWatchingAsync`. */
  async stopWatchingAsync(accountId: string, mailboxName: string): Promise<void> {
    return this.client.request<void>(MAIL_COMMANDS.stopWatch, {
      accountId,
      mailboxName,
    });
  }

  /**
   * Register a callback for new-mail notifications from any active watch.
   * `event.data` is a `MailNewMessagesEvent` — check `accountId`/`mailboxName`
   * before refreshing if watching more than one account.
   */
  onNewMessages(callback: EventCallback): void {
    this.client.on(MAIL_EVENTS.NEW_MESSAGES, callback);
  }

  /** Remove a new-mail callback registered with `onNewMessages`. */
  offNewMessages(callback: EventCallback): void {
    this.client.off(MAIL_EVENTS.NEW_MESSAGES, callback);
  }
}
