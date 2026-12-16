import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { HashRouter, Link, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";

import { ZH } from "./zh";

/* ---------- Language ---------- */

type Lang = "en" | "zh";
const HAS_ZH = false;
let currentLang: Lang = "en";
const LANG_KEY = "crm-lang-en-v2";
const readLang = (): Lang => {
  if (!HAS_ZH) return "en";
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {
    /* ignore */
  }
  return "en";
};
currentLang = readLang();
const locale = () => (currentLang === "zh" ? "zh-TW" : "en-CA");
function t(key: string, vars?: Record<string, string | number>) {
  let out = currentLang === "zh" ? (ZH[key] ?? key) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replace(`{${k}}`, String(v));
  return out;
}

/* ---------- Types (same shape as before, so saved data keeps working) ---------- */

type Channel = "email" | "sms" | "call";
type Region = "CA" | "US";

type Contact = {
  id: string;
  firstName: string;
  lastName: string;
  company: string;
  phone: string;
  email: string;
  region: Region;
  city: string;
  buildingUse: string;
  size: string;
  notes: string;
  replied: boolean;
  createdAt: string;
  updatedAt: string;
  history: { id: string; date: string; text: string }[];
};

type FollowUp = {
  id: string;
  contactId: string;
  channel: Channel;
  date: string;
  time: string;
  status: "pending" | "done" | "cancelled";
  subject: string;
  draft: string;
  sequenceId?: string;
};

type LegacyFollowUp = Omit<FollowUp, "channel"> & { channel: Channel | "call" };

type MessageTemplate = {
  id: string;
  channel: Channel;
  name: string;
  subject: string;
  body: string;
};

type CRMData = {
  version: number;
  owner: {
    name: string;
    role: string;
    company: string;
    site: string;
    email: string;
    caPhone: string;
    usPhone: string;
  };
  contacts: Contact[];
  followUps: FollowUp[];
  templates: MessageTemplate[];
  notice: string;
  demoDay?: string;
  demoCleared?: boolean;
};

type StoredCRMData = Omit<CRMData, "version" | "followUps"> & {
  version?: number;
  followUps: LegacyFollowUp[];
};

/* ---------- Dates (Toronto time) ---------- */

const TZ = "America/Toronto";

const torontoParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const v = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return { year: v("year"), month: v("month"), day: v("day") };
};

const todayISO = () => {
  const p = torontoParts();
  return `${p.year}-${p.month}-${p.day}`;
};

const toUTC = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d, 12);
};

const addDays = (iso: string, days: number) =>
  new Date(toUTC(iso) + days * 86400000).toISOString().slice(0, 10);

const diffDays = (a: string, b: string) => Math.round((toUTC(a) - toUTC(b)) / 86400000);

const zhDate = (date: Date, tz: string, withYear: boolean) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const v = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${withYear ? `${v("year")}年` : ""}${Number(v("month"))}月${Number(v("day"))}日`;
};

const fmtDate = (iso: string) => {
  const sameYear = iso.slice(0, 4) === todayISO().slice(0, 4);
  const date = new Date(toUTC(iso));
  if (currentLang === "zh") return zhDate(date, "UTC", !sameYear);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "UTC",
    ...(sameYear ? {} : { year: "numeric" }),
    month: "short",
    day: "numeric",
  }).format(date);
};

const fmtToday = (now: Date) =>
  currentLang === "zh"
    ? zhDate(now, TZ, true)
    : new Intl.DateTimeFormat("en-CA", {
        timeZone: TZ,
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(now);

const fmtClock = (now: Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  })
    .format(now)
    .replace(/\s?a\.?m\.?/i, " AM")
    .replace(/\s?p\.?m\.?/i, " PM");

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="topclock">
      <span className="tc-place">
        <Icon name="pin" />
        {t("Toronto")}
      </span>
      <span className="tc-date">{fmtToday(now)}</span>
      <span className="tc-time">{fmtClock(now)}</span>
    </div>
  );
}

const dueLabel = (iso: string) => {
  const d = diffDays(iso, todayISO());
  if (d === 0) return t("Today");
  if (d === 1) return t("Tomorrow");
  if (d === -1) return t("Yesterday");
  if (d < 0) return t("{n} days overdue", { n: -d });
  if (d < 7) return fmtDate(iso);
  return fmtDate(iso);
};

const followLabel = (iso: string) => {
  const d = diffDays(iso, todayISO());
  if (d === 0) return t("Follow up today");
  if (d === 1) return t("Follow up tomorrow");
  if (d > 1) return t("Follow up {date}", { date: fmtDate(iso) });
  return dueLabel(iso);
};

const relLabel = (iso: string) => (diffDays(iso, todayISO()) <= 1 ? dueLabel(iso) : "");

const padTime = (time: string) => {
  const [h = "0", m = "00"] = time.split(":");
  return `${String(Number(h) || 0).padStart(2, "0")}:${String(Number(m) || 0).padStart(2, "0")}`;
};

/* ---------- Helpers ---------- */

const uid = () => crypto.randomUUID();
const isRegion = (v: unknown): v is Region => v === "CA" || v === "US";
const isChannel = (v: unknown): v is Channel => v === "email" || v === "sms" || v === "call";
const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
const websiteHref = (s: string) => (/^https?:\/\//i.test(s.trim()) ? s.trim() : `https://${s.trim()}`);
const fullName = (c: Contact) => `${c.firstName} ${c.lastName}`.trim() || t("Unnamed");

const mailHref = (to: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

const pad2 = (n: number) => String(n).padStart(2, "0");
const icsStamp = (iso: string, time: string) => `${iso.replace(/-/g, "")}T${time.replace(":", "").slice(0, 4)}00`;
const gcalHref = (title: string, iso: string, time: string) => {
  const a = icsStamp(iso, time);
  const [h, m] = time.split(":").map(Number);
  const end = icsStamp(iso, `${pad2((h + (m >= 30 ? 1 : 0)) % 24)}:${pad2((m + 30) % 60)}`);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${a}/${end}&ctz=America/Toronto`;
};
const downloadIcs = (items: { id: string; title: string; date: string; time: string }[]) => {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Future Buildings CRM//EN"];
  items.forEach((i) => {
    const [h, m] = i.time.split(":").map(Number);
    const end = icsStamp(i.date, `${pad2((h + (m >= 30 ? 1 : 0)) % 24)}:${pad2((m + 30) % 60)}`);
    lines.push("BEGIN:VEVENT", `UID:${i.id}@future-buildings-crm`, `DTSTAMP:${icsStamp(todayISO(), "00:00")}`, `DTSTART;TZID=America/Toronto:${icsStamp(i.date, i.time)}`, `DTEND;TZID=America/Toronto:${end}`, `SUMMARY:${i.title.replace(/[,;\n]/g, " ")}`, "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", `DESCRIPTION:${i.title.replace(/[,;\n]/g, " ")}`, "END:VALARM", "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "follow-ups.ics";
  a.click();
  URL.revokeObjectURL(url);
};
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
const smsHref = (phone: string, body: string) => {
  const digits = phone.replace(/[^\d+]/g, "");
  const sep = /iPad|iPhone|iPod/.test(navigator.userAgent) ? "&" : "?";
  return `sms:${digits}${sep}body=${encodeURIComponent(body)}`;
};

const copyText = async (value: string) => {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
};

const fill = (text: string, c: Contact, owner: CRMData["owner"]) =>
  text
    .replace(/\[First name\]/gi, c.firstName || "there")
    .replace(/\[Last name\]/gi, c.lastName)
    .replace(/\[Company\]/gi, c.company || "your company")
    .replace(/\[My name\]/gi, owner.name);

/* ---------- Data ---------- */

const initialData: CRMData = {
  version: 4,
  owner: {
    name: "Josh Schwartz",
    role: "Sales Rep",
    company: "Future Buildings Inc.",
    site: "https://futurebuildings.com/",
    email: "jschwartz@torosteel.com",
    caPhone: "+1-437-566-5598",
    usPhone: "",
  },
  contacts: [],
  followUps: [],
  templates: [
    {
      id: "email-introduction",
      channel: "email",
      name: "Project introduction",
      subject: "Building options for [Company]",
      body: "Hi [First name],\n\nThank you for your interest in Future Buildings. I’m reaching out to learn more about what [Company] needs and to help you review the right building options.\n\nWould you have 10 minutes for a quick call this week?\n\nJosh Schwartz\nFuture Buildings Inc.",
    },
    {
      id: "sms-follow-up",
      channel: "sms",
      name: "Quick follow-up",
      subject: "",
      body: "Hi [First name], it’s Josh from Future Buildings. I’m following up about your building project at [Company]. When would be a good time for a quick call?",
    },
  ],
  notice: "",
};

const DEMO_CONTACT_ID = "example-contact";

function sanitizeCRM(raw: unknown): CRMData {
  if (!raw || typeof raw !== "object") return initialData;
  const parsed = raw as StoredCRMData;
  const owner = {
    ...initialData.owner,
    ...(parsed.owner && typeof parsed.owner === "object" ? parsed.owner : {}),
  };
  const contacts = (Array.isArray(parsed.contacts) ? parsed.contacts : [])
    .filter((c) => c && typeof c === "object" && c.id !== DEMO_CONTACT_ID)
    .map((c) => ({
      id: String(c.id || uid()),
      firstName: String(c.firstName ?? ""),
      lastName: String(c.lastName ?? ""),
      company: String(c.company ?? ""),
      phone: String(c.phone ?? ""),
      email: String(c.email ?? ""),
      region: isRegion(c.region) ? c.region : ("CA" as Region),
      city: String((c as Partial<Contact>).city ?? ""),
      buildingUse: String((c as Partial<Contact>).buildingUse ?? ""),
      size: String((c as Partial<Contact>).size ?? ""),
      notes: String(c.notes ?? ""),
      replied: Boolean(c.replied),
      createdAt: String(c.createdAt ?? new Date().toISOString()),
      updatedAt: String(c.updatedAt ?? new Date().toISOString()),
      history: (Array.isArray(c.history) ? c.history : []).map((e) => ({
        id: String(e?.id || uid()),
        date: String(e?.date || todayISO()),
        text: String(e?.text ?? ""),
      })),
    }));
  const ids = new Set(contacts.map((c) => c.id));
  const followUps = (Array.isArray(parsed.followUps) ? parsed.followUps : [])
    .filter(
      (f): f is FollowUp =>
        Boolean(f) &&
        typeof f === "object" &&
        f.contactId !== DEMO_CONTACT_ID &&
        isChannel(f.channel) &&
        ids.has(String(f.contactId)),
    )
    .map((f) => ({
      id: String(f.id || uid()),
      contactId: String(f.contactId),
      channel: f.channel,
      date: String(f.date || todayISO()),
      time: padTime(String(f.time || "09:30")),
      status:
        f.status === "done" || f.status === "cancelled" || f.status === "pending"
          ? f.status
          : ("pending" as const),
      subject: String(f.subject ?? ""),
      draft: String(f.draft ?? ""),
      sequenceId: f.sequenceId ? String(f.sequenceId) : undefined,
    }));
  const templates = (Array.isArray(parsed.templates) ? parsed.templates : initialData.templates)
    .filter((t) => t && typeof t === "object" && isChannel(t.channel))
    .map((t) => ({
      id: String(t.id || uid()),
      channel: t.channel,
      name: String(t.name ?? ""),
      subject: String(t.subject ?? ""),
      body: String(t.body ?? ""),
    }));
  return {
    version: 4,
    owner: {
      name: String(owner.name || initialData.owner.name),
      role: String(owner.role || initialData.owner.role),
      company: String(owner.company || initialData.owner.company),
      site: String(owner.site || initialData.owner.site),
      email: String(owner.email || initialData.owner.email),
      caPhone: String(owner.caPhone || initialData.owner.caPhone),
      usPhone: String(owner.usPhone ?? ""),
    },
    contacts,
    followUps,
    templates: templates.length ? templates : initialData.templates,
    notice: typeof parsed.notice === "string" ? parsed.notice : "",
    demoDay: typeof parsed.demoDay === "string" ? parsed.demoDay : undefined,
    demoCleared: parsed.demoCleared === true,
  };
}


/* ---------- Sample data (shown until cleared) ---------- */

function makeDemo(base: CRMData): CRMData {
  const today = todayISO();
  const now = new Date().toISOString();
  const P: [string, string, string, string, Region][] = [
    ["Maria", "Lopez", "Northline Logistics", "maria@northline.example", "CA"],
    ["David", "Chen", "Harbor Storage", "david@harbor.example", "US"],
    ["Priya", "Shah", "Kestrel Farms", "priya@kestrel.example", "US"],
    ["Tom", "Reid", "Reid Auto Group", "tom@reid.example", "CA"],
    ["Sarah", "Miller", "Prairie Equipment", "sarah@prairie.example", "US"],
    ["Luc", "Tremblay", "Tremblay Agri", "luc@tremblay.example", "CA"],
    ["Jessica", "Brown", "Summit Fitness", "jessica@summit.example", "US"],
    ["Ahmed", "Khan", "Khan Logistics", "ahmed@khan.example", "CA"],
    ["Emily", "Davis", "Lakeside Storage", "emily@lakeside.example", "US"],
    ["Marc", "Gagnon", "Gagnon Motors", "marc@gagnon.example", "CA"],
    ["Chris", "Johnson", "Redline Warehousing", "chris@redline.example", "US"],
    ["Nina", "Patel", "Patel Builders", "nina@patelbuilders.example", "CA"],
  ];
  const contacts: Contact[] = P.map((p, i) => ({
    id: `demo${i}`,
    firstName: p[0],
    lastName: p[1],
    company: p[2],
    phone: "",
    email: p[3],
    region: p[4],
    city: "",
    buildingUse: "",
    size: "",
    notes: "",
    replied: false,
    createdAt: now,
    updatedAt: now,
    history: [{ id: `dh${i}`, date: addDays(today, -8), text: `${t("Emailed")}: Building options for ${p[2]}` }],
  }));
  const CH: Channel[] = ["email", "sms", "call", "email", "email", "sms"];
  const TM = ["09:00", "10:30", "13:00", "14:30", "16:00"];
  const sig = "\n\nJosh Schwartz\nFuture Buildings Inc.";
  type Kind = "first" | "follow" | "options";
  const mk = (id: string, i: number, ch: Channel, off: number, time: string, status: FollowUp["status"], kind: Kind): FollowUp => {
    const q = P[i];
    const draft =
      kind === "first"
        ? ch === "email"
          ? `Hi ${q[0]},\n\nThank you for your interest in Future Buildings. I’m reaching out to learn more about what ${q[2]} needs and to help you review the right building options.\n\nWould you have 10 minutes for a quick call this week?${sig}`
          : ch === "sms"
            ? `Hi ${q[0]}, it’s Josh from Future Buildings. Just checking in on the building options for ${q[2]}. Is now a good time to chat?`
            : `Call ${q[0]} to review the quote for ${q[2]}.`
        : kind === "follow"
          ? ch === "email"
            ? `Hi ${q[0]},\n\nJust checking in on the building options for ${q[2]}. Happy to answer any questions.${sig}`
            : ch === "sms"
              ? `Hi ${q[0]}, it’s Josh from Future Buildings. Checking in on ${q[2]}. Is now a good time to chat?`
              : `Call to review the quote for ${q[2]}.`
          : ch === "email"
            ? `Hi ${q[0]},\n\nSharing a few building options for ${q[2]}. Let me know which one fits best.${sig}`
            : ch === "sms"
              ? `Hi ${q[0]}, it’s Josh from Future Buildings. Sent over the options for ${q[2]}. Any questions?`
              : `Intro call with ${q[0]} at ${q[2]}.`;
    const subject = ch !== "email" ? "" : kind === "follow" ? `Following up on ${q[2]}` : `Building options for ${q[2]}`;
    return { id, contactId: `demo${i}`, channel: ch, date: addDays(today, off), time, status, subject, draft };
  };
  const followUps: FollowUp[] = [];
  const firstOff = [-3, 0, 0, 5, -1, 1, 2, 3, 0, 7, -2, 4];
  const firstMode = [0, 1, 2, 0, 1, 0, 2, 1, 0, 2, 1, 0];
  firstOff.forEach((o, i) => followUps.push(mk(`demof${i}`, i, (["email", "sms", "call"] as Channel[])[firstMode[i]], o, "09:00", "pending", "first")));
  [-24, -17, -11, -6, 9, 12, 14, 16, 19, 21, 23, 26, 28, 31, 34, 38, 41, 45, 49, 53, 58, 63, 70, 77, 84, 92, 98, 105].forEach((o, k) => {
    const i = (k * 5 + (k % 3)) % 12;
    followUps.push(mk(`demox${k}`, i, CH[k % CH.length], o, TM[k % 5], o < -2 ? (k % 4 ? "done" : "cancelled") : "pending", "follow"));
  });
  const off3: number[] = [0, 0];
  for (let q = -30; q <= 150; q++) if (q !== 0) off3.push(q);
  [165, 180, 195, 210, 230, 250, 270, 300, 330, 360, 390].forEach((v) => off3.push(v));
  off3.forEach((o, k) => {
    const i = (k * 7 + (k % 4)) % 12;
    followUps.push(mk(`demoz${k}`, i, CH[(k + 1) % CH.length], o, TM[(k + 2) % 5], o < 0 ? "done" : "pending", "follow"));
  });
  [-10, -10, -9, -9, -9, -8, -8, -7, -7, -7, -6, -6, -5, -5, -5, -4, -4, -4].forEach((o, k) => {
    const i = (k * 7 + 2) % 12;
    followUps.push(mk(`demoy${k}`, i, CH[(k + 2) % CH.length], o, TM[(k + 1) % 5], k % 6 === 5 ? "cancelled" : "done", "options"));
  });
  return { ...base, contacts, followUps, demoDay: `${today}|2` };
}

const STORE_KEY = "future-buildings-crm-v2";

function useCRM() {
  const [data, setData] = useState<CRMData>(() => {
    try {
      const saved = localStorage.getItem(STORE_KEY);
      if (!saved) return makeDemo(initialData);
      const d = sanitizeCRM(JSON.parse(saved));
      if (!d.contacts.length && !d.followUps.length && !d.demoCleared) return makeDemo(d);
      return d.demoDay && d.demoDay !== `${todayISO()}|2` ? makeDemo(d) : d;
    } catch {
      return makeDemo(initialData);
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch {
      /* storage full or blocked */
    }
  }, [data]);
  return [data, setData] as const;
}

type CRM = {
  data: CRMData;
  setData: React.Dispatch<React.SetStateAction<CRMData>>;
};

const emailTemplates = (d: CRMData) => d.templates.filter((t) => t.channel === "email");

const makeFollowUp = (
  contact: Contact,
  date: string,
  tpl: MessageTemplate | undefined,
  owner: CRMData["owner"],
): FollowUp => ({
  id: uid(),
  contactId: contact.id,
  channel: tpl?.channel ?? "email",
  date,
  time: "09:00",
  status: "pending",
  subject: tpl ? fill(tpl.subject, contact, owner) : "",
  draft: tpl ? fill(tpl.body, contact, owner) : "",
});


const ICONS: Record<string, string> = {
  today: "M5 12.5l4.5 4.5L19 7.5",
  contacts: "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-4A3.5 3.5 0 0 0 5 17.5V19M10.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M14.5 5.2a3 3 0 0 1 0 5.6",
  templates: "M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-9zM4.5 7.5l7.5 5.5 7.5-5.5",
  pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  schedule: "M5 7.5A1.5 1.5 0 0 1 6.5 6h11A1.5 1.5 0 0 1 19 7.5v10a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5v-10zM5 10.5h14M9 4v3M15 4v3",
  profile: "M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 19.5a7 7 0 0 1 14 0",
};

const QI = {
  done: "M5 12.5l4.5 4.5L19 7.5",
  date: "M4 7h16v13H4zM4 11h16M8 4v4M16 4v4",
  reply: "M9 14L4 9l5-5M4 9h10a6 6 0 016 6v2",
  addcal: "M4 7h16v13H4zM4 11h16M8 4v4M16 4v4M12 14v4M10 16h4",
};
const QIcon = ({ k }: { k: keyof typeof QI }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginRight: 5, flex: "none" }}>
    <path d={QI[k]} />
  </svg>
);

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/* ---------- Small UI pieces ---------- */

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t("Close")}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const WHEN_OPTIONS: { label: string; days: number }[] = [
  { label: "Tomorrow", days: 1 },
  { label: "3 days", days: 3 },
  { label: "1 week", days: 7 },
];

function popStyle(el: HTMLElement | null, w: number, up: boolean): CSSProperties {
  if (!el) return {};
  const r = el.getBoundingClientRect();
  const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 12));
  const need = 360;
  if (!up && r.bottom + need > window.innerHeight && r.top > need) up = true;
  else if (up && r.top < need && window.innerHeight - r.bottom > need) up = false;
  return up
    ? { position: "fixed", left, right: "auto", top: "auto", bottom: window.innerHeight - r.top + 6, width: w }
    : { position: "fixed", left, right: "auto", bottom: "auto", top: r.bottom + 6, width: w };
}

function MiniCal({ onPick, chosen }: { onPick: (days: number) => void; chosen?: number | null }) {
  const today = todayISO();
  const [cur, setCur] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const first = new Date(Date.UTC(cur.y, cur.m, 1)).getUTCDay();
  const dim = new Date(Date.UTC(cur.y, cur.m + 1, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((first + dim) / 7) * 7 }, (_, i) => (i - first + 1 >= 1 && i - first + 1 <= dim ? i - first + 1 : 0));
  const go = (d: number) => setCur((c) => { const x = new Date(Date.UTC(c.y, c.m + d, 1)); return { y: x.getUTCFullYear(), m: x.getUTCMonth() }; });
  return (
    <>
      <div className="mc-head">
        <button type="button" onClick={() => go(-1)} aria-label="Previous month">‹</button>
        <span>{monthLabel(cur.y, cur.m)}</span>
        <button type="button" onClick={() => go(1)} aria-label="Next month">›</button>
      </div>
      <div className="mc-grid">
        {(currentLang === "zh" ? WEEKDAYS_ZH : WEEKDAYS_EN).map((w) => (
          <span key={w} className="mc-wd">{w}</span>
        ))}
        {cells.map((n, i) => {
          if (!n) return <span key={i} />;
          const iso = isoOf(cur.y, cur.m, n);
          return (
            <button type="button" key={i} disabled={iso < today} className={`${iso === today ? "today" : ""} ${chosen != null && iso === addDays(today, chosen) ? "chosen" : ""}`} onClick={() => onPick(Math.max(0, diffDays(iso, today)))}>
              {n}
            </button>
          );
        })}
      </div>
    </>
  );
}

function usePopover() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [open]);
  return [open, setOpen] as const;
}

function DateChip({ onPick, on }: { onPick: (days: number) => void; on?: boolean }) {
  const [openCal, setOpenCal] = usePopover();
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span className="datechip-wrap" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={`chip date-icon ${on ? "on" : ""}`} aria-label={t("Pick a date")} title={t("Pick a date")} onClick={() => setOpenCal((v) => !v)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
      </button>
      {openCal && (
        <div className="minical" style={popStyle(ref.current, 262, false)}>
          <MiniCal onPick={(d) => { onPick(d); setOpenCal(false); }} />
        </div>
      )}
    </span>
  );
}

function ChangeDate({ onPick, label, down, plain, icon }: { onPick: (days: number) => void; label?: string; down?: boolean; plain?: boolean; icon?: ReactNode }) {
  const [open, setOpen] = usePopover();
  const [chosen, setChosen] = useState<number | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span className="datechip-wrap" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={plain ? "btn soft" : "btn soft sm"} onClick={() => { setChosen(null); setOpen((v) => !v); }}>
        {icon}
        {label ?? t("Change date")}
      </button>
      {open && (
        <div className={`minical ${down ? "" : "up"}`} style={popStyle(ref.current, 262, !down)}>
          <div className="mc-quick">
            {WHEN_OPTIONS.map((o) => (
              <button type="button" key={o.days} className={chosen === o.days ? "on" : ""} onClick={() => setChosen(o.days)}>
                {t(o.label)}
              </button>
            ))}
          </div>
          <MiniCal chosen={chosen} onPick={setChosen} />
          <div className="mc-foot">
            <span>{chosen != null ? fmtDate(addDays(todayISO(), chosen)) : ""}</span>
            <button type="button" className="btn sm" disabled={chosen == null} onClick={() => { if (chosen != null) onPick(chosen); setOpen(false); }}>
              {t("Confirm")}
            </button>
          </div>
        </div>
      )}
    </span>
  );
}

function Confirm({ label, question, yes, onYes, down, plain, icon }: { label: string; question: string; yes: string; onYes: () => void; down?: boolean; plain?: boolean; icon?: ReactNode }) {
  const [open, setOpen] = usePopover();
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span className="datechip-wrap" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className={plain ? "btn soft" : "btn soft sm"} onClick={() => setOpen((v) => !v)}>
        {icon}
        {label}
      </button>
      {open && (
        <div className={`minical confirm ${down ? "" : "up"}`} style={popStyle(ref.current, 260, !down)}>
          <p>{question}</p>
          <div className="row gap">
            <button type="button" className="btn sm" onClick={() => { onYes(); setOpen(false); }}>{yes}</button>
            <button type="button" className="btn soft sm" onClick={() => setOpen(false)}>{t("Cancel")}</button>
          </div>
        </div>
      )}
    </span>
  );
}

function WhenChips({ onPick, extra }: { onPick: (days: number) => void; extra?: ReactNode }) {
  return (
    <div className="chips">
      {WHEN_OPTIONS.map((o) => (
        <button key={o.days} className="chip" onClick={() => onPick(o.days)}>
          {t(o.label)}
        </button>
      ))}
      <DateChip onPick={onPick} />
      {extra}
    </div>
  );
}


function SaveBar({ dirty, onSave, saved, extra }: { dirty: boolean; onSave: () => void; saved: boolean; extra?: ReactNode }) {
  return (
    <div className="savebar">
      {extra}
      <span className="saved-note">{dirty ? t("Unsaved changes") : saved ? t("Saved") : ""}</span>
      <button className="btn" disabled={!dirty} onClick={onSave}>
        {t("Save")}
      </button>
    </div>
  );
}

function useSaved() {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const id = window.setTimeout(() => setSaved(false), 2500);
    return () => window.clearTimeout(id);
  }, [saved]);
  return [saved, setSaved] as const;
}

/* ---------- Draft sheet: review, open in email app, mark sent ---------- */

function useWide() {
  const q = "(min-width: 1000px)";
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

function ChIcon({ ch, size = 18 }: { ch: Channel; size?: number }) {
  const p = { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (ch === "sms")
    return (
      <svg {...p}><path d="M4 5h16v11H9l-5 4z" /></svg>
    );
  if (ch === "call")
    return (
      <svg {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z" /></svg>
    );
  return (
    <svg {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
  );
}
const chLabel = (ch: Channel) => (ch === "call" ? t("Call") : ch === "sms" ? t("Text") : t("Email"));

function AddrEdit({ value, prefix, placeholder, onSave }: { value: string; prefix: string; placeholder: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  const commit = () => {
    const x = v.trim();
    if (x !== value) onSave(x);
  };
  return (
    <span className="addr-edit">
      {prefix && <span className="addr-prefix">{prefix}</span>}
      <input value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && (e.currentTarget.blur())} />
    </span>
  );
}

function DraftBody({
  crm,
  followUp,
  onClose,
  inline,
}: {
  crm: CRM;
  followUp: FollowUp;
  onClose: () => void;
  inline?: boolean;
}) {
  const { data, setData } = crm;
  const contact = data.contacts.find((c) => c.id === followUp.contactId);
  const [channel, setChannelRaw] = useState<Channel>(followUp.channel);
  const [subject, setSubject] = useState(followUp.subject);
  const [body, setBody] = useState(followUp.draft);
  const [sent, setSent] = useState(false);
  const setChannel = (ch: Channel) => {
    setChannelRaw(ch);
    if (!contact || ch === "call") return;
    const tpl = data.templates.find((x) => x.channel === ch);
    if (!tpl) return;
    const own = ch === followUp.channel && followUp.draft.trim();
    setSubject(own ? followUp.subject : fill(tpl.subject, contact, data.owner));
    setBody(own ? followUp.draft : fill(tpl.body, contact, data.owner));
  };
  const [copied, setCopied] = useState(false);
  if (!contact) return null;

  const templates = data.templates.filter((t) => t.channel === channel);
  const canText = Boolean(contact.phone.trim());
  const canEmail = isValidEmail(contact.email);

  const applyTemplate = (id: string) => {
    const t = data.templates.find((x) => x.id === id);
    if (!t) return;
    setSubject(fill(t.subject, contact, data.owner));
    setBody(fill(t.body, contact, data.owner));
  };

  const open = () => {
    window.location.href =
      channel === "call" ? telHref(contact.phone) : channel === "sms" ? smsHref(contact.phone, body) : mailHref(contact.email, subject, body);
    setSent(true);
  };

  const copy = async () => {
    const ok = await copyText(channel === "sms" ? body : `Subject: ${subject}\n\n${body}`);
    setCopied(ok);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const snooze = (days: number) => {
    setData((d) => ({
      ...d,
      followUps: d.followUps.map((x) => (x.id === followUp.id ? { ...x, date: addDays(todayISO(), days) } : x)),
    }));
    onClose();
  };

  const markReplied = () => {
    setData((d) => ({
      ...d,
      followUps: d.followUps.map((x) =>
        x.contactId === contact.id && x.status === "pending" ? { ...x, status: "done" as const } : x,
      ),
      contacts: d.contacts.map((c) =>
        c.id === contact.id
          ? { ...c, replied: true, history: [{ id: uid(), date: todayISO(), text: t("Replied") }, ...c.history] }
          : c,
      ),
    }));
    onClose();
  };

  const finish = (days: number | null) => {
    setData((d) => {
      const today = todayISO();
      const follow: FollowUp[] = d.followUps.map((f) =>
        f.id === followUp.id ? { ...f, status: "done" as const, subject, draft: body, channel } : f,
      );
      const tpl = emailTemplates(d)[0] ?? d.templates[0];
      const next =
        days !== null
          ? [makeFollowUp(contact, addDays(today, days), tpl, d.owner)]
          : [];
      const note = {
        id: uid(),
        date: today,
        text: channel === "call" ? t("Called") : channel === "sms" ? t("Texted") : `${t("Emailed")}: ${subject || t("(no subject)")}`,
      };
      return {
        ...d,
        followUps: [...follow, ...next],
        contacts: d.contacts.map((c) =>
          c.id === contact.id ? { ...c, history: [note, ...c.history], updatedAt: new Date().toISOString() } : c,
        ),
      };
    });
    onClose();
  };

  return (
    <div className="draft">
      {inline && (
        <div className="draft-head">
          <div>
            <Link to={`/contacts/${contact.id}`} className="name">
              {fullName(contact)}
              <span className="flag">{contact.region === "US" ? "🇺🇸" : "🇨🇦"}</span>
            </Link>
            <div className="sub">{contact.company}</div>
          </div>
          <span className={`due ${followUp.date < todayISO() ? "late" : ""}`}>{dueLabel(followUp.date)}</span>
        </div>
      )}
      {!sent ? (
        <div className="stack">
          <div className="row wrap quiet-actions">
            <Confirm icon={<QIcon k="done" />} label={t("Mark as done")} question={t("Mark this follow up as done?")} yes={t("Yes, done")} onYes={() => setSent(true)} />
            <ChangeDate icon={<QIcon k="date" />} onPick={snooze} />
            <Confirm icon={<QIcon k="reply" />} label={t("They replied")} question={t("Mark as replied? This stops follow ups for this person.")} yes={t("Yes, they replied")} onYes={markReplied} />
            <a
              className="btn soft sm"
              target="_blank"
              rel="noreferrer"
              href={gcalHref(`${channel === "call" ? t("Call") : channel === "sms" ? t("Text") : t("Email")}: ${fullName(contact)}`, followUp.date, followUp.time)}
            >
              <QIcon k="addcal" />
              {t("Add to calendar")}
            </a>
          </div>
          <div className="seg" role="tablist">
            <button className={`ch-email ${channel === "email" ? "on" : ""}`} onClick={() => setChannel("email")} aria-label={t("Email")} title={t("Email")}><ChIcon ch="email" /></button>
            <button className={`ch-sms ${channel === "sms" ? "on" : ""}`} onClick={() => setChannel("sms")} aria-label={t("Text")} title={t("Text")}><ChIcon ch="sms" /></button>
            <button className={`ch-call ${channel === "call" ? "on" : ""}`} onClick={() => setChannel("call")} aria-label={t("Call")} title={t("Call")}><ChIcon ch="call" /></button>
          </div>
          <div className="field addr-field">
            <span>{t("To")}</span>
            <div className="addr-wrap">
              <AddrEdit
                key={channel === "email" ? "e" + contact.id : "p" + contact.id}
                value={channel === "email" ? contact.email : contact.phone}
                prefix={channel === "email" ? "" : `${contact.region === "US" ? "🇺🇸" : "🇨🇦"} +1`}
                placeholder={channel === "email" ? t("Add email") : t("Add phone")}
                onSave={(v) =>
                  crm.setData((d) => ({
                    ...d,
                    contacts: d.contacts.map((c) => (c.id === contact.id ? { ...c, [channel === "email" ? "email" : "phone"]: v } : c)),
                  }))
                }
              />
            </div>
          </div>
          {channel !== "call" && templates.length > 1 && (
            <Pick
              wide
              label={t("Change template")}
              value=""
              placeholder={t("Change template")}
              options={templates.map((x) => ({ value: x.id, text: x.name }))}
              onChange={(id) => id && applyTemplate(id)}
            />
          )}
          {channel === "email" && (
            <label className="field">
              <span>{t("Subject")}</span>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </label>
          )}
          <div className="field">
            <span className="msg-label">{channel === "call" ? t("Call notes") : t("Message")}</span>
            <textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="row end gap">
            {channel !== "call" && (
              <button type="button" className="btn soft sm" onClick={copy}>
                {copied ? t("Copied") : t("Copy message")}
              </button>
            )}
            <button
              className="btn sm"
              onClick={() => {
                open();
                setSent(true);
              }}
              disabled={channel === "email" ? !canEmail : !canText}
              title={channel === "email" && !canEmail ? t("Add a valid email first") : undefined}
            >
              {channel === "call" ? t("Call now") : channel === "sms" ? t("Send text") : t("Send email")}
            </button>
          </div>
          {channel === "email" && !canEmail && (
            <div className="hint warn">{t("Add a valid email in the To field.")}</div>
          )}
        </div>
      ) : (
        <div className="stack">
          <p className="lead">{t("Nice. When should this person come back to your list?")}</p>
          <WhenChips
            onPick={(days) => finish(days)}
            extra={
              <button className="chip quiet" onClick={() => finish(null)}>
                {t("No more follow ups")}
              </button>
            }
          />
          <button className="link" onClick={() => setSent(false)}>
            {t("Back to the draft")}
          </button>
        </div>
      )}
    </div>
  );
}

function DraftSheet({ crm, followUp, onClose }: { crm: CRM; followUp: FollowUp; onClose: () => void }) {
  const contact = crm.data.contacts.find((c) => c.id === followUp.contactId);
  if (!contact) return null;
  return (
    <Modal title={fullName(contact)} onClose={onClose}>
      <DraftBody key={followUp.id} crm={crm} followUp={followUp} onClose={onClose} />
    </Modal>
  );
}

/* ---------- Today ---------- */

function FollowRow({ crm, f, on, onPick }: { crm: CRM; f: FollowUp; on: boolean; onPick: () => void }) {
  const contact = crm.data.contacts.find((c) => c.id === f.contactId);
  if (!contact) return null;
  const overdue = f.status === "pending" && diffDays(f.date, todayISO()) < 0;
  return (
    <button className={`rowsel ${on ? "on" : ""}`} onClick={onPick}>
      <span className="rs-main">
        <span className="rs-name">
          {fullName(contact)}
          <span className="flag">{contact.region === "US" ? "🇺🇸" : "🇨🇦"}</span>
          <span className={`chtag ch-${f.channel}`} title={chLabel(f.channel)}><ChIcon ch={f.channel} size={14} /></span>
        </span>
        {[contact.city, contact.buildingUse, contact.size].filter(Boolean).length > 0 && (
          <span className="rs-sub">{[contact.city, contact.buildingUse, contact.size].filter(Boolean).join(" · ")}</span>
        )}
      </span>
      <span className={`due ${overdue ? "late" : ""}`}>{f.status === "done" ? t("Completed") : f.status === "cancelled" ? t("Cancelled") : overdue ? dueLabel(f.date) : ""}</span>
    </button>
  );
}

function Today({ crm }: { crm: CRM }) {
  const { data } = crm;
  const wide = useWide();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<FollowUp | null>(null);
  const [tab, setTab] = useState<"due" | "overdue" | "today" | "later">("due");
  const today = todayISO();
  const pending = data.followUps
    .filter((f) => f.status === "pending" && data.contacts.some((c) => c.id === f.contactId))
    .sort((a, b) => a.date.localeCompare(b.date));
  const due = pending.filter((f) => f.date <= today);
  const later = pending.filter((f) => f.date > today);
  const overdue = due.filter((f) => f.date < today);
  const dueToday = due.filter((f) => f.date === today);
  const shown = tab === "overdue" ? overdue : tab === "today" ? dueToday : tab === "later" ? later : due;
  const current = shown.find((f) => f.id === pickedId) ?? shown[0];
  const pick = (k: "overdue" | "today" | "later") => {
    setTab((v) => (v === k ? "due" : k));
    setPickedId(null);
  };

  return (
    <>
      <div className="stats">
        <button className={`stat ${overdue.length > 0 ? "late" : ""} ${tab === "overdue" ? "on" : ""}`} onClick={() => pick("overdue")}>
          <div className="num">{overdue.length}</div>
          <div className="lab">{t("Overdue")}</div>
        </button>
        <button className={`stat ${tab === "today" ? "on" : ""}`} onClick={() => pick("today")}>
          <div className="num">{dueToday.length}</div>
          <div className="lab">{t("Due today")}</div>
        </button>
        <button className={`stat ${tab === "later" ? "on" : ""}`} onClick={() => pick("later")}>
          <div className="num">{later.length}</div>
          <div className="lab">{t("Upcoming")}</div>
        </button>
      </div>

      {pending.length === 0 ? (
        <div className="empty">
          <p>{data.contacts.length === 0 ? t("Add your first contact and a follow up will appear here.") : t("Nothing is due today.")}</p>
          <Link to="/contacts?new=1" className="btn">
            {t("Add contact")}
          </Link>
        </div>
      ) : (
        <div className="split">
          <div className="split-list">
            <h3>{t("To follow up")}</h3>
            <div className="list">
              {shown.length === 0 && <div className="hint">{t("Nothing here.")}</div>}
              {shown.map((f) => (
                <FollowRow
                  key={f.id}
                  crm={crm}
                  f={f}
                  on={wide && current?.id === f.id}
                  onPick={() => (wide ? setPickedId(f.id) : setSheet(f))}
                />
              ))}
            </div>
          </div>
          {wide && current && (
            <aside className="split-detail panel">
              <DraftBody key={current.id} crm={crm} followUp={current} onClose={() => setPickedId(null)} inline />
            </aside>
          )}
        </div>
      )}

      {sheet && <DraftSheet crm={crm} followUp={sheet} onClose={() => setSheet(null)} />}
    </>
  );
}

/* ---------- Contacts ---------- */

function ContactForm({
  crm,
  onClose,
}: {
  crm: CRM;
  onClose: (id?: string) => void;
}) {
  const { data, setData } = crm;
  const [f, setF] = useState({ firstName: "", lastName: "", company: "", email: "", phone: "", city: "", buildingUse: "", size: "", notes: "" });
  const [region, setRegion] = useState<Region>("CA");
  const [days, setDays] = useState<number | null>(null);
  const [templateId, setTemplateId] = useState(emailTemplates(data)[0]?.id ?? "");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((v) => ({ ...v, [k]: e.target.value }));
  const valid = (f.firstName.trim() || f.lastName.trim()) && (!f.email.trim() || isValidEmail(f.email));

  const save = () => {
    const now = new Date().toISOString();
    const contact: Contact = {
      id: uid(),
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      company: f.company.trim(),
      phone: f.phone.trim(),
      email: f.email.trim(),
      region,
      city: "",
      buildingUse: f.buildingUse.trim(),
      size: "",
      notes: f.notes.trim(),
      replied: false,
      createdAt: now,
      updatedAt: now,
      history: [],
    };
    setData((d) => {
      const tpl = d.templates.find((t) => t.id === templateId) ?? emailTemplates(d)[0];
      return {
        ...d,
        contacts: [contact, ...d.contacts],
        followUps:
          days === null
            ? d.followUps
            : [...d.followUps, makeFollowUp(contact, addDays(todayISO(), days), tpl, d.owner)],
      };
    });
    onClose(contact.id);
  };

  return (
    <Modal title={t("New contact")} onClose={() => onClose()}>
      <div className="stack">
        <div className="grid2">
          <label className="field">
            <span>{t("First name")}</span>
            <input autoFocus value={f.firstName} onChange={set("firstName")} />
          </label>
          <label className="field">
            <span>{t("Last name")}</span>
            <input value={f.lastName} onChange={set("lastName")} />
          </label>
        </div>
        <label className="field">
          <span>{t("Email")}</span>
          <input type="email" value={f.email} onChange={set("email")} />
        </label>
        <div className="grid2">
          <label className="field">
            <span>{t("Company")}</span>
            <input value={f.company} onChange={set("company")} />
          </label>
          <label className="field">
            <span>{t("Phone")}</span>
            <div className="phone"><span className="cc-pick"><button type="button" className={region === "CA" ? "on" : ""} onClick={() => setRegion("CA")}>🇨🇦</button><button type="button" className={region === "US" ? "on" : ""} onClick={() => setRegion("US")}>🇺🇸</button><i>+1</i></span><input type="tel" value={f.phone} onChange={set("phone")} /></div>
          </label>
        </div>
        <label className="field">
          <span>{t("Project")}</span>
          <input placeholder={t("Warehouse, 40 x 60 ft, Toronto")} value={f.buildingUse} onChange={set("buildingUse")} />
        </label>
        <label className="field">
          <span>{t("Notes")}</span>
          <textarea rows={3} value={f.notes} onChange={set("notes")} />
        </label>
        <div className="field">
          <span>{t("First follow up")}</span>
          <div className="chips">
            {WHEN_OPTIONS.map((o) => (
              <button key={o.days} className={`chip ${days === o.days ? "on" : ""}`} onClick={() => setDays(o.days)}>
                {t(o.label)}
              </button>
            ))}
            <DateChip onPick={(d) => setDays(d)} on={days !== null && !WHEN_OPTIONS.some((o) => o.days === days)} />
            <button className={`chip quiet ${days === null ? "on" : ""}`} onClick={() => setDays(null)}>
              {t("None")}
            </button>
          </div>
        </div>
        {days !== null && emailTemplates(data).length > 1 && (
          <label className="field">
            <span>{t("Email template")}</span>
            <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              {emailTemplates(data).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="row end">
          <button className="btn soft" onClick={() => onClose()}>
            {t("Cancel")}
          </button>
          <button className="btn" disabled={!valid} onClick={save}>
            {t("Save contact")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Contacts({ crm, selectedId }: { crm: CRM; selectedId?: string }) {
  const { data } = crm;
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [reg, setReg] = useState<"all" | Region>("all");
  const [sort, setSort] = useState<{ key: "created" | "name" | "company" | "due"; dir: 1 | -1 }>({ key: "due", dir: 1 });
  const pickSort = (key: "created" | "name" | "company" | "due") =>
    setSort((v) => (v.key === key ? { key, dir: (v.dir * -1) as 1 | -1 } : { key, dir: key === "created" ? -1 : 1 }));
  const [adding, setAdding] = useState(() => window.location.hash.includes("new=1"));
  const nextFor = (id: string) =>
    data.followUps
      .filter((f) => f.contactId === id && f.status === "pending")
      .sort((a, b) => a.date.localeCompare(b.date))[0];

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const nextDate = (id: string) =>
      data.followUps
        .filter((f) => f.contactId === id && f.status === "pending")
        .map((f) => f.date)
        .sort()[0] ?? "9999-99-99";
    const list = data.contacts
      .filter((c) => reg === "all" || c.region === reg)
      .filter((c) =>
        !term ? true : [c.firstName, c.lastName, c.company, c.email, c.phone].join(" ").toLowerCase().includes(term),
      );
    const val = (c: Contact) =>
      sort.key === "name" ? fullName(c).toLowerCase() : sort.key === "company" ? (c.company || "\uffff").toLowerCase() : sort.key === "due" ? nextDate(c.id) : c.createdAt;
    return [...list].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * sort.dir);
  }, [data.contacts, data.followUps, q, reg, sort]);

  return (
    <>
      <header className="page-head row between">
        <div>
          <h1>{t("Contacts")}</h1>
        </div>
        <button className="btn" onClick={() => setAdding(true)}>
          {t("Add contact")}
        </button>
      </header>
      {data.contacts.length > 0 && (
        <div className="row gap wrap filter-row">
          <input className="search" placeholder={t("Search")} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="chips">
            <button className={`chip ${reg === "all" ? "on" : ""}`} onClick={() => setReg("all")}>
              {t("All")}
            </button>
            <button className={`chip ${reg === "CA" ? "on" : ""}`} onClick={() => setReg("CA")}>
              🇨🇦
            </button>
            <button className={`chip ${reg === "US" ? "on" : ""}`} onClick={() => setReg("US")}>
              🇺🇸
            </button>
          </div>
        </div>
      )}
      {data.contacts.length === 0 ? (
        <div className="empty">
          <p>{t("No contacts yet.")}</p>
        </div>
      ) : (
        <div className="plain-list">
          <div className={`plain-head ${selectedId !== undefined ? "compact" : ""}`}>
            {(
              [
                ["name", t("Name")],
                ["company", t("Company")],
                ["due", t("Next")],
              ] as const
            ).map(([k, label]) => (
              <button key={k} className={`sort ${sort.key === k ? "on" : ""} ${k === "due" ? "end" : ""}`} onClick={() => pickSort(k)}>
                {label}
                <svg className="sort-arrow" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{sort.key === k ? (sort.dir === 1 ? <path d="M12 19V5M6 11l6-6 6 6" /> : <path d="M12 5v14M6 13l6 6 6-6" />) : <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />}</svg>
              </button>
            ))}
          </div>
          {rows.map((c) => {
            const n = nextFor(c.id);
            return (
              <Link key={c.id} to={`/contacts/${c.id}`} className={`plain-row ${selectedId === c.id ? "on" : ""} ${selectedId !== undefined ? "compact" : ""}`}>
                <span className="pr-main">
                  <span className="pr-name">
                    {fullName(c)}
                    <span className="flag">{c.region === "US" ? "🇺🇸" : "🇨🇦"}</span>
                  </span>
                  <span className="pr-sub">{c.company}</span>
                </span>
                <span className="pr-sub pr-hide">{c.email}</span>
                <span className="pr-sub pr-hide">{c.phone ? `${c.region === "US" ? "🇺🇸" : "🇨🇦"} +1 ${c.phone}` : ""}</span>
                <span className="pr-date">{c.replied ? t("Replied") : n ? followLabel(n.date) : t("No follow up")}</span>
              </Link>
            );
          })}
          {rows.length === 0 && <div className="empty small">{t("Nobody matches that search.")}</div>}
        </div>
      )}
      {adding && (
        <ContactForm
          crm={crm}
          onClose={(id) => {
            setAdding(false);
            if (id) nav(`/contacts/${id}`);
          }}
        />
      )}
    </>
  );
}


function ContactDetails({ contact, onSave }: { contact: Contact; onSave: (p: Partial<Contact>) => void }) {
  const pick = (c: Contact) => ({
    firstName: c.firstName,
    lastName: c.lastName,
    company: c.company,
    email: c.email,
    phone: c.phone,
    notes: c.notes,
    region: c.region,
    city: "",
    buildingUse: [c.buildingUse, c.size, c.city].filter(Boolean).join(", "),
    size: "",
  });
  const [d, setD] = useState(() => pick(contact));
  const [saved, setSaved] = useSaved();
  const base = pick(contact);
  const dirty = (Object.keys(d) as (keyof typeof d)[]).some((k) => d[k] !== base[k]);
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setD((v) => ({ ...v, [k]: e.target.value }));
  return (
    <section className="panel">
      <h3>{t("Details")}</h3>
      <div className="stack">
        <div className="grid2">
          <label className="field">
            <span>{t("First name")}</span>
            <input value={d.firstName} onChange={set("firstName")} />
          </label>
          <label className="field">
            <span>{t("Last name")}</span>
            <input value={d.lastName} onChange={set("lastName")} />
          </label>
        </div>
        <label className="field">
          <span>{t("Email")}</span>
          <input type="email" value={d.email} onChange={set("email")} />
        </label>
        <div className="grid2">
          <label className="field">
            <span>{t("Company")}</span>
            <input value={d.company} onChange={set("company")} />
          </label>
          <label className="field">
            <span>{t("Phone")}</span>
            <div className="phone"><span className="cc-pick"><button type="button" className={d.region === "CA" ? "on" : ""} onClick={() => setD((v) => ({ ...v, region: "CA" }))}>🇨🇦</button><button type="button" className={d.region === "US" ? "on" : ""} onClick={() => setD((v) => ({ ...v, region: "US" }))}>🇺🇸</button><i>+1</i></span><input type="tel" value={d.phone} onChange={set("phone")} /></div>
          </label>
        </div>
        <label className="field">
          <span>{t("Project")}</span>
          <input placeholder={t("Warehouse, 40 x 60 ft, Toronto")} value={d.buildingUse} onChange={set("buildingUse")} />
        </label>
        <label className="field">
          <span>{t("Notes")}</span>
          <textarea rows={2} value={d.notes} onChange={set("notes")} />
        </label>
        <SaveBar
          dirty={dirty}
          saved={saved}
          onSave={() => {
            onSave({
              firstName: d.firstName.trim(),
              lastName: d.lastName.trim(),
              company: d.company.trim(),
              email: d.email.trim(),
              phone: d.phone.trim(),
              notes: d.notes.trim(),
              region: d.region,
              city: "",
              buildingUse: d.buildingUse.trim(),
              size: "",
            });
            setSaved(true);
          }}
        />
      </div>
    </section>
  );
}

function ContactsLayout({ crm }: { crm: CRM }) {
  const { id } = useParams();
  const wide = useWide();
  const nav = useNavigate();
  const firstId = crm.data.contacts[0]?.id;
  useEffect(() => {
    if (wide && !id && firstId) nav(`/contacts/${firstId}`, { replace: true });
  }, [wide, id, firstId, nav]);
  if (!wide) return id ? <ContactPage crm={crm} /> : <Contacts crm={crm} />;
  return (
    <div className="split">
      <div className="split-list">
        <Contacts crm={crm} selectedId={id ?? ""} />
      </div>
      <div className="split-detail free">{id ? <ContactPage crm={crm} embedded /> : null}</div>
    </div>
  );
}

function ContactPage({ crm, embedded }: { crm: CRM; embedded?: boolean }) {
  const { id } = useParams();
  const nav = useNavigate();
  const { data, setData } = crm;
  const contact = data.contacts.find((c) => c.id === id);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<FollowUp | null>(null);

  if (!contact) {
    return (
      <div className="empty">
        <p>{t("That contact is not here.")}</p>
        <Link to="/contacts" className="btn">
          {t("Back to contacts")}
        </Link>
      </div>
    );
  }

  const next = data.followUps
    .filter((f) => f.contactId === contact.id && f.status === "pending")
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  const patch = (p: Partial<Contact>) =>
    setData((d) => ({
      ...d,
      contacts: d.contacts.map((c) => (c.id === contact.id ? { ...c, ...p, updatedAt: new Date().toISOString() } : c)),
    }));

  const [flashed, setFlashed] = useState(false);
  const flash = () => {
    setFlashed(true);
    setTimeout(() => setFlashed(false), 2500);
  };

  const schedule = (days: number) => {
    flash();
    log(t("Next follow up set for {date}", { date: fmtDate(addDays(todayISO(), days)) }));
    setData((d) => {
      const date = addDays(todayISO(), days);
      const existing = d.followUps.find((f) => f.contactId === contact.id && f.status === "pending");
      if (existing)
        return { ...d, followUps: d.followUps.map((f) => (f.id === existing.id ? { ...f, date } : f)) };
      const tpl = emailTemplates(d)[0] ?? d.templates[0];
      return {
        ...d,
        contacts: d.contacts.map((c) => (c.id === contact.id ? { ...c, replied: false } : c)),
        followUps: [...d.followUps, makeFollowUp(contact, date, tpl, d.owner)],
      };
    });
  };

  const unreply = () =>
    setData((d) => {
      const last = d.followUps.filter((f) => f.contactId === contact.id && f.status !== "pending").sort((a, b) => b.date.localeCompare(a.date))[0];
      return {
        ...d,
        followUps: d.followUps.map((f) => (last && f.id === last.id ? { ...f, status: "pending" as const } : f)),
        contacts: d.contacts.map((c) => (c.id === contact.id ? { ...c, replied: false, history: c.history.filter((h, i) => !(i === 0 && h.text === t("Replied"))) } : c)),
      };
    });

  const stop = () => {
    log(t("Stopped following up"));
    setData((d) => ({
      ...d,
      followUps: d.followUps.map((f) =>
        f.contactId === contact.id && f.status === "pending" ? { ...f, status: "cancelled" as const } : f,
      ),
    }));
  };

  const log = (text: string) =>
    setData((d) => ({
      ...d,
      contacts: d.contacts.map((c) => (c.id === contact.id ? { ...c, history: [{ id: uid(), date: todayISO(), text }, ...c.history] } : c)),
    }));

  const addNote = () => {
    if (!note.trim()) return;
    patch({ history: [{ id: uid(), date: todayISO(), text: note.trim() }, ...contact.history] });
    setNote("");
  };

  const remove = () => {
    setData((d) => ({
      ...d,
      contacts: d.contacts.filter((c) => c.id !== contact.id),
      followUps: d.followUps.filter((f) => f.contactId !== contact.id),
    }));
    nav("/contacts");
  };

  return (
    <>
      {!embedded && (
        <Link to="/contacts" className="back">
          {t("Contacts")}
        </Link>
      )}
      <div className="panel one-card">
      <header className="page-head">
        <h1 className="nameline">
          {fullName(contact)}
          {contact.company && <span className="co">{contact.company}</span>}
        </h1>
      </header>

      <div className="nextbar">
        <div className="inline-lv">
          <div className="label">{t("Next follow up")}</div>
          <div className="big">
            {contact.replied && !next ? t("They replied") : next ? `${fmtDate(next.date)}` : t("None scheduled")}
            {next && relLabel(next.date) && <span className="nb-rel">{relLabel(next.date)}</span>}
            {flashed && <span className="nb-rel">{t("Saved")}</span>}
          </div>
        </div>
        <div className="nb-actions">
          {contact.replied && (
            <button className="btn soft" onClick={unreply}>
              {t("Not replied")}
            </button>
          )}
          <ChangeDate plain down onPick={schedule} label={next ? t("Change date") : t("Schedule follow up")} />
          {next && <Confirm plain down label={t("Stop following up")} question={t("Stop following up with this person?")} yes={t("Yes, stop")} onYes={stop} />}
          {next && (
            <button className="btn" onClick={() => setOpen(next)}>
              {t("Write message")}
            </button>
          )}
        </div>
      </div>

      <div className="cols">
        <ContactDetails key={contact.id} contact={contact} onSave={patch} />

      <section className="panel">
        <h3>{t("Contact log")}</h3>
        <div className="chips log-quick">
          {["Called", "Left voicemail", "Texted", "Emailed", "Met in person"].map((x) => (
            <button type="button" key={x} className="chip" onClick={() => setNote(t(x))}>
              {t(x)}
            </button>
          ))}
        </div>
        <div className="row gap">
          <input
            className="grow"
            placeholder={t("e.g. Called, he will reply next week")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addNote()}
          />
          <button className="btn soft" onClick={addNote} disabled={!note.trim()}>
            {t("Add")}
          </button>
        </div>
        <div className="history">
          {contact.history.length === 0 && <div className="hint">{t("Nothing yet.")}</div>}
          {contact.history.map((h) => (
            <div key={h.id} className="h-row">
              <span className="h-date">{fmtDate(h.date)}</span>
              <span className="grow">{h.text}</span>
              <Confirm plain down label={t("Delete")} question={t("Delete this entry?")} yes={t("Delete")} onYes={() => patch({ history: contact.history.filter((e) => e.id !== h.id) })} />
            </div>
          ))}
        </div>
      </section>
      </div>

      <div className="danger-zone">
        <Confirm plain down label={t("Delete contact")} question={t("Delete this contact and all their follow ups? This cannot be undone.")} yes={t("Delete")} onYes={remove} />
      </div>

      </div>

      {open && <DraftSheet crm={crm} followUp={open} onClose={() => setOpen(null)} />}
    </>
  );
}


const monthLabel = (y: number, m: number) =>
  currentLang === "zh"
    ? `${y}年${m + 1}月`
    : new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m, 1)));

const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_ZH = ["日", "一", "二", "三", "四", "五", "六"];
const isoOf = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

function NewFollowUp({ crm, date, onClose }: { crm: CRM; date: string; onClose: () => void }) {
  const { data, setData } = crm;
  const [contactId, setContactId] = useState(data.contacts[0]?.id ?? "");
  const [channel, setChannel] = useState<Channel>("email");
  const [when, setWhen] = useState(date);
  const [time, setTime] = useState("09:00");
  const contact = data.contacts.find((c) => c.id === contactId);
  const tpls = data.templates.filter((x) => x.channel === channel);
  const [tplId, setTplId] = useState(tpls[0]?.id ?? "");
  const tpl = data.templates.find((x) => x.id === tplId && x.channel === channel) ?? tpls[0];
  const ok = Boolean(contact && when);

  if (data.contacts.length === 0)
    return (
      <Modal title={t("New follow up")} onClose={onClose}>
        <div className="stack">
          <p className="lead">{t("Add a contact first.")}</p>
          <Link className="btn" to="/contacts?new=1" onClick={onClose}>
            {t("Add contact")}
          </Link>
        </div>
      </Modal>
    );

  const save = () => {
    if (!contact) return;
    const f = makeFollowUp(contact, when, tpl, data.owner);
    f.channel = channel;
    f.time = time;
    setData((d) => ({ ...d, followUps: [...d.followUps, f] }));
    onClose();
  };

  return (
    <Modal title={t("New follow up")} onClose={onClose}>
      <div className="stack">
        <label className="field">
          <span>{t("Contact")}</span>
          <select value={contactId} onChange={(e) => setContactId(e.target.value)}>
            {data.contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {fullName(c)}
                {c.company ? ` · ${c.company}` : ""}
              </option>
            ))}
          </select>
        </label>
        <div className="seg">
          <button className={`ch-email ${channel === "email" ? "on" : ""}`} onClick={() => setChannel("email")} aria-label={t("Email")} title={t("Email")}><ChIcon ch="email" /></button>
          <button className={`ch-sms ${channel === "sms" ? "on" : ""}`} onClick={() => setChannel("sms")} aria-label={t("Text")} title={t("Text")}><ChIcon ch="sms" /></button>
          <button className={`ch-call ${channel === "call" ? "on" : ""}`} onClick={() => setChannel("call")} aria-label={t("Call")} title={t("Call")}><ChIcon ch="call" /></button>
        </div>
        <div className="grid2">
          <label className="field">
            <span>{t("Date")}</span>
            <input type="date" value={when} onChange={(e) => setWhen(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("Time")}</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        {tpls.length > 1 && (
          <label className="field">
            <span>{t("Template")}</span>
            <select value={tpl?.id ?? ""} onChange={(e) => setTplId(e.target.value)}>
              {tpls.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="row end">
          <button className="btn soft" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button className="btn" disabled={!ok} onClick={save}>
            {t("Save")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Pick<V extends string | number>({ label, value, options, onChange, placeholder, wide }: { label: string; value: V; options: { value: V; text: string }[]; onChange: (v: V) => void; placeholder?: string; wide?: boolean }) {
  const [openMenu, setOpenMenu] = useState(false);
  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenu]);
  const cur = options.find((o) => o.value === value);
  const menuRef = (el: HTMLDivElement | null) => el?.querySelector<HTMLElement>(".on")?.scrollIntoView({ block: "nearest" });
  return (
    <div className={`pick ${wide ? "wide" : ""}`} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="cal-select" aria-label={label} aria-expanded={openMenu} onClick={() => setOpenMenu((v) => !v)}>
        {cur?.text ?? placeholder}
      </button>
      {openMenu && (
        <div className="pick-menu" role="listbox" ref={menuRef}>
          {options.map((o) => (
            <button
              type="button"
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              className={o.value === value ? "on" : ""}
              onClick={() => {
                onChange(o.value);
                setOpenMenu(false);
              }}
            >
              {o.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const CAL_START = Date.UTC(2025, 0, 1) - new Date(Date.UTC(2025, 0, 1)).getUTCDay() * 864e5;
const CAL_WEEKS = Math.ceil((Date.UTC(2050, 11, 31) - CAL_START) / (7 * 864e5)) + 1;
const calDate = (w: number, d: number) => {
  const dt = new Date(CAL_START + (w * 7 + d) * 864e5);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), n: dt.getUTCDate() };
};
const weekOfMonth = (y: number, m: number) => Math.max(0, Math.floor((Date.UTC(y, m, 1) - CAL_START) / (7 * 864e5)));
const weeksOfMonth = (y: number, m: number) => {
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Math.ceil((first + dim) / 7);
};

function Schedule({ crm }: { crm: CRM }) {
  const { data, setData } = crm;
  const today = todayISO();
  const [cursor, setCursor] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }));
  const [selected, setSelected] = useState(today);
  const [adding, setAdding] = useState<string | null>(null);
  const [open, setOpen] = useState<FollowUp | null>(null);

  const move = (delta: number) =>
    setCursor((c) => {
      const d = new Date(Date.UTC(c.y, c.m + delta, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
    });

  const scrollRef = useRef<HTMLDivElement>(null);
  const fromScroll = useRef(false);
  const [calH, setCalH] = useState(0);
  const rh = calH ? calH / weeksOfMonth(cursor.y, cursor.m) : 96;
  const lastRh = useRef(rh);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setCalH(el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || !calH) return;
    if (fromScroll.current) {
      fromScroll.current = false;
      el.scrollTop = (el.scrollTop / lastRh.current) * rh;
    } else {
      el.scrollTop = weekOfMonth(cursor.y, cursor.m) * rh;
    }
    lastRh.current = rh;
  }, [cursor.y, cursor.m, calH]);
  const snapTimer = useRef<number | undefined>(undefined);
  const onCalScroll = () => {
    const el = scrollRef.current;
    if (!el || !calH) return;
    const idx = Math.max(0, Math.min(CAL_WEEKS - 1, Math.round(el.scrollTop / lastRh.current) + 1));
    const { y, m } = calDate(idx, 3);
    if (y !== cursor.y || m !== cursor.m) {
      fromScroll.current = true;
      setCursor({ y, m });
    }
  };

  const live = data.followUps.filter((f) => data.contacts.some((c) => c.id === f.contactId));
  const byDay = (iso: string) => live.filter((f) => f.date === iso && f.status !== "cancelled");
  const dayItems = byDay(selected).sort((a, b) => a.time.localeCompare(b.time));
  const overdueAll = selected === today ? live.filter((f) => f.status === "pending" && f.date < today).sort((a, b) => a.date.localeCompare(b.date)) : [];
  const shownItems = [...overdueAll, ...dayItems];
  const wide = useWide();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const curr = shownItems.find((f) => f.id === pickedId) ?? shownItems.find((f) => f.status === "pending") ?? shownItems[0];
  const weekdays = currentLang === "zh" ? WEEKDAYS_ZH : WEEKDAYS_EN;

  const cancel = (id: string) =>
    setData((d) => ({ ...d, followUps: d.followUps.map((f) => (f.id === id ? { ...f, status: "cancelled" as const } : f)) }));

  return (
    <>
      <header className="page-head row between wrap">
        <div>
          <h1>{t("Schedule")}</h1>
        </div>
        <div className="row gap">
          <button
            className="btn soft"
            onClick={() =>
              downloadIcs(
                live
                  .filter((f) => f.status === "pending")
                  .map((f) => ({ id: f.id, title: `${f.channel === "call" ? t("Call") : f.channel === "sms" ? t("Text") : t("Email")}: ${fullName(data.contacts.find((c) => c.id === f.contactId)!)}`, date: f.date, time: f.time })),
              )
            }
          >
            {t("Export to calendar")}
          </button>
          <button className="btn" onClick={() => setAdding(selected)}>
            {t("New follow up")}
          </button>
        </div>
      </header>

      <div className="sched">
      <section className="panel cal">
        <div className="cal-head">
          <div className="cal-title row gap">
            <Pick
              label="Year"
              value={cursor.y}
              options={Array.from({ length: 26 }, (_, i) => 2025 + i).map((y) => ({ value: y, text: currentLang === "zh" ? `${y}年` : String(y) }))}
              onChange={(y) => setCursor((c) => ({ ...c, y }))}
            />
            <Pick
              label="Month"
              value={cursor.m}
              options={Array.from({ length: 12 }, (_, i) => ({
                value: i,
                text: currentLang === "zh" ? `${i + 1}月` : new Intl.DateTimeFormat("en-CA", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, i, 1))),
              }))}
              onChange={(m) => setCursor((c) => ({ ...c, m }))}
            />
          </div>
          <div className="row gap">
            <button
              className="btn soft"
              onClick={() => {
                const ty = Number(today.slice(0, 4)), tm = Number(today.slice(5, 7)) - 1;
                fromScroll.current = false;
                setCursor({ y: ty, m: tm });
                setSelected(today);
                const el = scrollRef.current;
                if (el && calH) {
                  lastRh.current = calH / weeksOfMonth(ty, tm);
                  el.scrollTop = weekOfMonth(ty, tm) * lastRh.current;
                }
              }}
            >
              {t("Today")}
            </button>
            <button className="icon-btn soft-bg" onClick={() => move(-1)} aria-label="Previous month">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
            </button>
            <button className="icon-btn soft-bg" onClick={() => move(1)} aria-label="Next month">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          </div>
        </div>
        <div className="cal-wds">
          {weekdays.map((w) => (
            <div key={w} className="cal-wd">
              {w}
            </div>
          ))}
        </div>
        <div className="cal-scroll" ref={scrollRef} onScroll={onCalScroll} style={{ ["--rh" as string]: `${rh}px` }}>
          {Array.from({ length: CAL_WEEKS }, (_, w) => {
            const snap = calDate(w, 0).n <= 7 && Array.from({ length: 7 }, (_, d) => calDate(w, d).n).includes(1);
            return (
              <div key={w} className={`cal-week ${snap ? "snap" : ""}`}>
                {Array.from({ length: 7 }, (_, d) => {
                  const { y, m, n } = calDate(w, d);
                  const iso = isoOf(y, m, n);
                  const items = byDay(iso);
                  const shown = items.length > 3 ? 2 : items.length;
                  const other = y !== cursor.y || m !== cursor.m;
                  return (
                    <button
                      key={iso}
                      className={`cal-cell ${iso === today ? "today" : ""} ${iso === selected ? "sel" : ""} ${other ? "other" : ""}`}
                      onClick={() => setSelected(iso)}
                    >
                      <span className="cal-num">{n === 1 ? (currentLang === "zh" ? `${m + 1}月1日` : `${new Intl.DateTimeFormat("en-CA", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2000, m, 1)))} 1`) : n}</span>
                      <span className="cal-names">
                        {items.slice(0, shown).map((f) => {
                          const c = data.contacts.find((x) => x.id === f.contactId);
                          return (
                            <span key={f.id} className={`cal-name ${f.status !== "pending" ? "done" : iso < today ? "late" : ""}`}>
                              {c ? fullName(c) : ""}
                            </span>
                          );
                        })}
                        {items.length > 3 && <span className="cal-more">+{items.length - 2}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel daypanel">
        {selected !== today && (
          <div className="row between">
            <h3>{fmtDate(selected)}</h3>
          </div>
        )}
        {shownItems.length === 0 ? (
          <div className="empty small">{t("Nothing scheduled this day.")}</div>
        ) : (
          <div className="daysplit">
            <div className="list">
              {shownItems.map((f) => (
                <FollowRow key={f.id} crm={crm} f={f} on={wide && curr?.id === f.id} onPick={() => (wide ? setPickedId(f.id) : f.status === "pending" && setOpen(f))} />
              ))}
            </div>
            {wide && curr && curr.status !== "pending" && (
              <div className="daydetail">
                <section className="panel">
                  <h3>{fullName(data.contacts.find((c) => c.id === curr.contactId)!)}</h3>
                  <div className="hint">{curr.status === "done" ? t("Completed") : t("Cancelled")} · {fmtDate(curr.date)}</div>
                  {curr.subject && <p><b>{curr.subject}</b></p>}
                  <p style={{ whiteSpace: "pre-wrap" }}>{curr.draft}</p>
                  <div className="row end">
                    <button
                      className="btn soft sm"
                      onClick={() => setData((d) => ({ ...d, followUps: d.followUps.map((x) => (x.id === curr.id ? { ...x, status: "pending" as const } : x)), contacts: d.contacts.map((c) => (c.id === curr.contactId ? { ...c, replied: false } : c)) }))}
                    >
                      {t("Mark as not done")}
                    </button>
                  </div>
                </section>
              </div>
            )}
            {wide && curr && curr.status === "pending" && (
              <div className="daydetail">
                <DraftBody key={curr.id} crm={crm} followUp={curr} onClose={() => setPickedId(null)} inline />
              </div>
            )}
          </div>
        )}
      </section>
      </div>

      {adding && <NewFollowUp crm={crm} date={adding} onClose={() => setAdding(null)} />}
      {open && <DraftSheet crm={crm} followUp={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/* ---------- Templates ---------- */

function TemplateEditor({ tpl, onSave, onDelete, canDelete }: { tpl: MessageTemplate; onSave: (p: Partial<MessageTemplate>) => void; onDelete: () => void; canDelete: boolean }) {
  const [d, setD] = useState({ name: tpl.name, subject: tpl.subject, body: tpl.body });
  const [saved, setSaved] = useSaved();
  const dirty = d.name !== tpl.name || d.subject !== tpl.subject || d.body !== tpl.body;
  return (
    <section className="panel">
      <div className="stack">
        <label className="field">
          <span>{t("Template name")}</span>
          <input value={d.name} onChange={(e) => setD((v) => ({ ...v, name: e.target.value }))} />
        </label>
        {tpl.channel === "email" && (
          <label className="field">
            <span>{t("Subject")}</span>
            <input value={d.subject} onChange={(e) => setD((v) => ({ ...v, subject: e.target.value }))} />
          </label>
        )}
        <label className="field">
          <span>{t("Message")}</span>
          <textarea rows={10} value={d.body} onChange={(e) => setD((v) => ({ ...v, body: e.target.value }))} />
        </label>
        <div className="hint">{t("Placeholders: [First name], [Last name], [Company], [My name]. They fill in for each contact.")}</div>
        <SaveBar
          dirty={dirty}
          saved={saved}
          onSave={() => {
            onSave(d);
            setSaved(true);
          }}
          extra={canDelete ? <Confirm plain label={t("Delete template")} question={t("Delete this template?")} yes={t("Delete")} onYes={onDelete} /> : undefined}
        />
      </div>
    </section>
  );
}

function Templates({ crm }: { crm: CRM }) {
  const { data, setData } = crm;
  const [selected, setSelected] = useState(data.templates[0]?.id ?? "");
  const tpl = data.templates.find((x) => x.id === selected) ?? data.templates[0];

  const patch = (p: Partial<MessageTemplate>) =>
    setData((d) => ({ ...d, templates: d.templates.map((x) => (x.id === tpl?.id ? { ...x, ...p } : x)) }));

  const add = (channel: Channel) => {
    const nt: MessageTemplate = {
      id: uid(),
      channel,
      name: channel === "email" ? t("Blank email") : t("Blank text"),
      subject: "",
      body: "",
    };
    setData((d) => ({ ...d, templates: [...d.templates, nt] }));
    setSelected(nt.id);
  };

  const remove = () => {
    if (!tpl || data.templates.length <= 1) return;
    setData((d) => ({ ...d, templates: d.templates.filter((x) => x.id !== tpl.id) }));
    setSelected(data.templates.find((x) => x.id !== tpl.id)?.id ?? "");
  };

  return (
    <>
      <header className="page-head row between wrap">
        <div>
          <h1>{t("Templates")}</h1>
        </div>
        <div className="row gap">
          <button className="btn soft" onClick={() => add("email")}>
            {t("New email")}
          </button>
          <button className="btn soft" onClick={() => add("sms")}>
            {t("New text")}
          </button>
        </div>
      </header>
      <div className="chips tpl-tabs">
        {[...data.templates].sort((a, b) => (a.channel === b.channel ? 0 : a.channel === "email" ? -1 : 1)).map((x) => (
          <button key={x.id} className={`chip ${x.id === tpl?.id ? "on" : ""}`} onClick={() => setSelected(x.id)}>
            <span className={`chtag ch-${x.channel}`} title={chLabel(x.channel)}><ChIcon ch={x.channel} size={14} /></span>
            {x.name || t("Untitled")}
          </button>
        ))}
      </div>
      {tpl && (
        <TemplateEditor key={tpl.id} tpl={tpl} onSave={patch} onDelete={remove} canDelete={data.templates.length > 1} />
      )}
    </>
  );
}

/* ---------- Profile ---------- */

function Profile({ crm, lang, onLang }: { crm: CRM; lang: Lang; onLang: (l: Lang) => void }) {
  const { data, setData } = crm;
  const o = data.owner;
  const [d, setD] = useState(o);
  const [saved, setSaved] = useSaved();
  const dirty = (Object.keys(d) as (keyof typeof d)[]).some((k) => d[k] !== o[k]);
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setD((v) => ({ ...v, [k]: e.target.value }));
  const noCode = (v: string) => v.replace(/^\+1[\s-]*/, "");
  const setPhone = (k: "caPhone" | "usPhone") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const x = e.target.value.replace(/^\+1[\s-]*/, "");
    setD((v) => ({ ...v, [k]: x.trim() ? `+1-${x}` : "" }));
  };
  return (
    <>
      <header className="page-head">
        <h1>{t("Profile")}</h1>
      </header>
      <section className="panel">
        <div className="stack">
          <div className="grid2">
            <label className="field">
              <span>{t("Name")}</span>
              <input value={d.name} onChange={set("name")} />
            </label>
            <label className="field">
              <span>{t("Role")}</span>
              <input value={d.role} onChange={set("role")} />
            </label>
          </div>
          <div className="grid2">
            <label className="field">
              <span>{t("Company")}</span>
              <input value={d.company} onChange={set("company")} />
            </label>
            <label className="field">
              <span>{t("Email")}</span>
              <input type="email" value={d.email} onChange={set("email")} />
            </label>
          </div>
          <div className="grid2">
            <div className="field">
              <span>{t("Phone")}</span>
              <div className="phone"><span className="cc">🇨🇦 +1</span><input type="tel" value={noCode(d.caPhone)} onChange={setPhone("caPhone")} /></div>
            </div>
            <div className="field">
              <span>{t("Phone")}</span>
              <div className="phone"><span className="cc">🇺🇸 +1</span><input type="tel" value={noCode(d.usPhone)} onChange={setPhone("usPhone")} /></div>
            </div>
          </div>
          {HAS_ZH && (
            <div className="field">
              <span>{t("Language")}</span>
              <div className="chips">
                <button type="button" className={`chip ${lang === "en" ? "on" : ""}`} onClick={() => onLang("en")}>English</button>
                <button type="button" className={`chip ${lang === "zh" ? "on" : ""}`} onClick={() => onLang("zh")}>{lang === "zh" ? "中文" : "Chinese"}</button>
              </div>
            </div>
          )}
          <SaveBar
            dirty={dirty}
            saved={saved}
            onSave={() => {
              setData((x) => ({ ...x, owner: { ...d } }));
              setSaved(true);
            }}
          />
        </div>
      </section>
      <section className="links-plain">
        <div className="field">
          <span>{t("Company websites")}</span>
          <div className="site-links">
            <a href="https://futurebuildings.com/" target="_blank" rel="noreferrer">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></svg>
              futurebuildings.com
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg>
            </a>
            <a href="https://torosteelbuildings.com/" target="_blank" rel="noreferrer">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></svg>
              torosteelbuildings.com
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9" /></svg>
            </a>
          </div>
        </div>
      </section>
      <footer className="credit">
        <a href="https://wanshulu.com" target="_blank" rel="noreferrer">Design by Wanshu Lu</a>
      </footer>
    </>
  );
}

/* ---------- Shell ---------- */

function Shell() {
  const [data, setData] = useCRM();
  const [lang, setLang] = useState<Lang>(currentLang);
  const pickLang = (l: Lang) => {
    currentLang = l;
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* ignore */
    }
    setLang(l);
  };
  const crm: CRM = { data, setData };
  const dueCount = data.followUps.filter(
    (f) => f.status === "pending" && f.date <= todayISO() && data.contacts.some((c) => c.id === f.contactId),
  ).length;

  return (
    <div className="app" key={lang}>
      <nav className="top">
        <div className="brand">
          <Link to="/" className="brand-link">
            <span>Future Buildings</span>
            <span className="brand2">Toro Steel</span>
          </Link>
        </div>
        <Clock />
        <div className="tabs">
          <NavLink to="/" end>
            <Icon name="schedule" />
            <span>{t("Schedule")}</span>
            {dueCount > 0 && <span className="count">{dueCount}</span>}
          </NavLink>
          <NavLink to="/contacts">
            <Icon name="contacts" />
            <span>{t("Contacts")}</span>
          </NavLink>
          <NavLink to="/templates">
            <Icon name="templates" />
            <span>{t("Templates")}</span>
          </NavLink>
          <NavLink to="/profile">
            <Icon name="profile" />
            <span>{t("Profile")}</span>
          </NavLink>
        </div>
      </nav>
      <main className="main">
        <Routes>
          <Route path="/" element={<Schedule crm={crm} />} />
          <Route path="/contacts/:id?" element={<ContactsLayout crm={crm} />} />
          
          <Route path="/templates" element={<Templates crm={crm} />} />
          <Route path="/profile" element={<Profile crm={crm} lang={lang} onLang={pickLang} />} />
          <Route path="*" element={<Today crm={crm} />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
