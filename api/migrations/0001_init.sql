-- Who opened a lead's /processos link, who began, who sent: the first schema of leads.db.
-- Names follow WaHub's link-tracking epic (AmiticIA-AutoSys/wahub#1133, #1143) so the export maps 1:1.
-- Never edit this file once shipped: db.ts refuses to boot on a changed checksum. Add 0002_….sql instead.

-- The person a link was made for, known by the name and company the link carries (?nome=&empresa=).
CREATE TABLE lead (
  id         TEXT PRIMARY KEY,
  lead_key   TEXT NOT NULL UNIQUE,            -- leadKey(nome, empresa): lowercase, runs of spaces collapsed
  nome       TEXT NOT NULL,
  empresa    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL                    -- ISO 8601 UTC, like every time here
) STRICT;

-- One open of the page, one start of the form, one submission.
CREATE TABLE event (
  id          TEXT PRIMARY KEY,               -- uuid; 'log-<sha256 of the line>' when rebuilt from nginx's log
  lead_id     TEXT REFERENCES lead(id) ON DELETE CASCADE,  -- NULL: a visit without a personal link
  link_code   TEXT,                           -- WaHub's tracked-link code (?wh=), when the link had one
  type        TEXT NOT NULL CHECK (type IN ('opened', 'started', 'submitted')),
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  channel     TEXT NOT NULL DEFAULT '',       -- ?utm_medium= (whatsapp, email, manual); '' unknown
  ref         TEXT NOT NULL DEFAULT '',       -- ?ref= (partner), cleaned
  ua_family   TEXT NOT NULL DEFAULT 'other',  -- Chrome, Safari, WhatsApp, bot...: never a version or a device
  class       TEXT NOT NULL CHECK (class IN ('human', 'preview', 'bot')),
  origin      TEXT NOT NULL CHECK (origin IN ('beacon', 'form', 'access_log')),
  ip_hash     TEXT NOT NULL DEFAULT ''        -- salted per process: a burst, never a person
) STRICT;
CREATE INDEX event_lead ON event (lead_id, occurred_at);
CREATE INDEX event_time ON event (occurred_at);

-- What the form sent. Its id is also the id of its 'submitted' event.
CREATE TABLE submission (
  id          TEXT PRIMARY KEY,
  lead_id     TEXT REFERENCES lead(id) ON DELETE CASCADE,
  received_at TEXT NOT NULL,
  mail        TEXT NOT NULL CHECK (mail IN ('sent', 'failed', 'disabled')),
  mail_error  TEXT,
  ip_hash     TEXT NOT NULL DEFAULT '',
  payload     TEXT NOT NULL CHECK (json_valid(payload))
) STRICT;

-- The one "opened" mail a lead earns per 24 h. The claim is the dedupe, so it survives a restart.
CREATE TABLE notification (
  id         TEXT PRIMARY KEY,
  lead_id    TEXT NOT NULL REFERENCES lead(id) ON DELETE CASCADE,
  event_id   TEXT REFERENCES event(id) ON DELETE SET NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('opened')),
  claimed_at TEXT NOT NULL,
  outcome    TEXT NOT NULL CHECK (outcome IN ('pending', 'sent', 'failed'))
) STRICT;
CREATE INDEX notification_lead ON notification (lead_id, kind, claimed_at);
