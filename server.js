const { createServer } = require("http");
const { readFileSync } = require("fs");
const { join, extname } = require("path");

const PORT = process.env.PORT || 3000;
const PUB = join(__dirname, "public");
const SITE = "Go Go Mango";
const SHOP_EMAIL = "thailand@thaistreet-gourmetbygrace.com";
const EMAIL_RE = /^[^\s@]+@[^\s@,;]+$/;

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif",
  ".ico": "image/x-icon", ".xml": "application/xml; charset=utf-8", ".txt": "text/plain; charset=utf-8",
};

function readBody(req, limit = 20000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function decodeForm(raw) {
  const o = {};
  for (const part of raw.split("&")) {
    if (!part) continue;
    const i = part.indexOf("=");
    const k = decodeURIComponent(part.slice(0, i < 0 ? part.length : i).replace(/\+/g, " "));
    const v = i < 0 ? "" : decodeURIComponent(part.slice(i + 1).replace(/\+/g, " "));
    if (!(k in o)) o[k] = v;
  }
  return o;
}
const clean = (s, max) => String(s || "").replace(/[\r\n]+/g, " ").replace(/[<>]/g, "").trim().slice(0, max);

function send(res, code, body, type, extra) {
  const headers = { "Content-Type": type, "Content-Length": Buffer.byteLength(body), "X-Robots-Tag": "noindex, nofollow" };
  for (const [k, v] of Object.entries(extra || {})) headers[k] = v;
  res.writeHead(code, headers);
  res.end(body);
}

function serveStatic(req, res, pathname) {
  let rel = pathname === "/" ? "/index.html" : pathname;
  if (!/\.[a-z0-9]+$/i.test(rel)) rel += ".html";
  let file;
  try { file = readFileSync(join(PUB, rel)); }
  catch { try { file = readFileSync(join(PUB, "404.html")); rel = "/404.html"; } catch { return send(res, 404, "not found", "text/plain"); } }
  const code = rel.endsWith("404.html") && pathname !== "/404" ? 404 : 200;
  send(res, code, file, MIME[extname(rel).toLowerCase()] || "application/octet-stream");
}

async function formError(res, msg) {
  console.log("CONTACTREJECT", msg);
  const body = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Message not sent — ${SITE}</title></head><body style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;background:#f5f1e8;color:#1c2333;display:grid;place-items:center;min-height:100vh;margin:0"><main style="max-width:520px;padding:40px 26px;background:#fdfaf3;border:1px solid rgba(22,33,58,.30);border-radius:16px;text-align:center"><h1 style="font-size:26px;margin:0 0 12px">Message not sent</h1><p style="margin:0 0 18px">${msg}</p><p style="margin:0">Please <a href="/contact" style="color:#a9852f;font-weight:600">try again</a> or email the team behind Go Go Mango at <a href="mailto:${SHOP_EMAIL}" style="color:#a63a24;font-weight:600">${SHOP_EMAIL}</a>.</p></main></body></html>`;
  send(res, 400, body, "text/html; charset=utf-8");
}

async function handleContact(req, res) {
  let raw;
  try { raw = await readBody(req); }
  catch { return formError(res, "That message was too long or didn't arrive."); }
  const f = decodeForm(raw);
  const name = clean(f.name, 120), phone = clean(f.phone, 40), email = clean(f.email, 160), message = clean(f.message, 2000);
  if (!name || !message) return formError(res, "Please add your name and a message.");
  if (email && !EMAIL_RE.test(email)) return formError(res, "That email address doesn't look right.");
  const key = process.env.BREVO_API_KEY || "";
  const alias = process.env.MAIL_ALIAS || "jarvis+websites@onsmalltalk.com";
  const toEmail = process.env.MAIL_TO || "jarvis+websites@onsmalltalk.com";
  const toName = process.env.MAIL_TO_NAME || SITE;
  if (!key) return formError(res, "The message form isn't configured on this server yet — please try again shortly.");
  const origin = `https://${(req.headers.host || "").split(":")[0]}`;
  const text = [
    `From: ${name}${phone ? " (" + phone + ")" : ""} <${email || "not given"}>`,
    "", message, "",
    `Sent via the ${SITE} contact form`, "Reply-To: " + alias,
    "IP: " + ((req.socket && req.socket.remoteAddress) || "?"),
  ].join("\n");
  const html = `<p><b>From:</b> ${name}${phone ? " (" + phone + ")" : ""} &lt;${email || "not given"}&gt;</p>` +
    `<p>${message.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>` +
    `<hr><p>Sent via the <a href="${origin}/contact">${SITE} contact form</a>.<br>Reply-To: ${alias}<br>IP: ${req.socket ? req.socket.remoteAddress : "?"}</p>`;
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify({
        sender: { name: SITE, email: alias },
        to: [{ email: toEmail, name: toName }],
        replyTo: { email: alias, name: SITE },
        subject: `[Go Go Mango] website contact from ${name}`,
        textContent: text, htmlContent: html,
      }),
    });
    const bodyTxt = await r.text();
    if (!r.ok) { console.log("MAILERR", r.status, bodyTxt.slice(0, 300)); return formError(res, "We couldn't deliver your message just now — please try again in a moment."); }
    console.log("MAILSENT", r.status, (JSON.parse(bodyTxt).messageId || ""));
  } catch (e) {
    console.log("MAILERR", e.message);
    return formError(res, "We couldn't deliver your message just now — please try again in a moment, or email the team behind Go Go Mango.");
  }
  res.writeHead(303, { Location: "/thanks", "X-Robots-Tag": "noindex, nofollow" });
  res.end();
}

async function handleReservation(req, res) {
  let raw;
  try { raw = await readBody(req); }
  catch { return resvError(res, "That request didn't arrive — please try again."); }
  const f = decodeForm(raw);
  const name = clean(f.name, 120), phone = clean(f.phone, 40), email = clean(f.email, 160);
  const date = clean(f.date, 20), time = clean(f.time, 20), party = clean(f.party, 40);
  const notes = clean(f.notes, 1000);
  if (!name || !date || !time || !party) return resvError(res, "Please add your name, a date, a time, and a party size.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return resvError(res, "That date or time didn't look right — pick from the pickers.");
  if (email && !EMAIL_RE.test(email)) return resvError(res, "That email address doesn't look right.");
  if (!phone && !email) return resvError(res, "Add a phone or an email so the team can confirm the table.");
  const key = process.env.BREVO_API_KEY || "";
  const alias = process.env.MAIL_ALIAS || "jarvis+websites@onsmalltalk.com";
  const toEmail = process.env.MAIL_TO || "jarvis+websites@onsmalltalk.com";
  const toName = process.env.MAIL_TO_NAME || SITE;
  if (!key) return resvError(res, "The request form isn't configured on this server yet — please try again shortly.");
  const origin = `https://${(req.headers.host || "").split(":")[0]}`;
  const head = `From: ${name} — table for ${party}, ${date} at ${time} — ${phone ? "phone " + phone : ""}${phone && email ? ", " : ""}${email ? "email " + email : ""}`;
  const text = [head, "", notes ? "Notes: " + notes : "Notes: (none)", "", `Sent via the ${SITE} table-request form`, "Reply-To: " + alias, "IP: " + ((req.socket && req.socket.remoteAddress) || "?")].join("\n");
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<p><b>Table request:</b> for ${esc(party)}, ${esc(date)} at ${esc(time)}</p>` +
    `<p><b>From:</b> ${esc(name)} — ${esc(phone ? "phone " + phone : "")}${phone && email ? ", " : ""}${esc(email ? "email " + email : "")}</p>` +
    `<p><b>Notes:</b> ${notes ? esc(notes) : "(none)"}</p>` +
    `<hr><p>Sent via the <a href="${origin}/reserve">${SITE} table-request form</a>.<br>Reply-To: ${alias}<br>IP: ${req.socket ? req.socket.remoteAddress : "?"}</p>`;
  try {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify({
        sender: { name: SITE, email: alias },
        to: [{ email: toEmail, name: toName }],
        replyTo: { email: alias, name: SITE },
        subject: `[${SITE}] table request from ${name} — party ${party}, ${date} ${time}`,
        textContent: text, htmlContent: html,
      }),
    });
    const bodyTxt = await r.text();
    if (!r.ok) { console.log("MAILERR", r.status, bodyTxt.slice(0, 300)); return resvError(res, "We couldn't send your request just now — please try again in a moment."); }
    console.log("RESVSENT", r.status, (JSON.parse(bodyTxt).messageId || ""));
  } catch (e) {
    console.log("MAILERR", e.message);
    return resvError(res, "We couldn't send your request just now — please try again, or call the counter.");
  }
  res.writeHead(303, { Location: "/reserve-thanks", "X-Robots-Tag": "noindex, nofollow" });
  res.end();
}

function resvError(res, msg) {
  console.log("RESVREJECT", msg);
  const body = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Request not sent — ${SITE}</title></head><body style="font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;background:#f5f1e8;color:#1c2333;display:grid;place-items:center;min-height:100vh;margin:0"><main style="max-width:520px;padding:40px 26px;background:#fdfaf3;border:1px solid rgba(22,33,58,.30);border-radius:16px;text-align:center"><h1 style="font-size:26px;margin:0 0 12px">Request not sent</h1><p style="margin:0 0 18px">${msg}</p><p style="margin:0">Please <a href="/reserve" style="color:#a9852f;font-weight:600">try again</a> or call the counter at <a href="tel:+120****5534" style="color:#a63a24;font-weight:600">(206) 643-5534</a>.</p></main></body></html>`;
  send(res, 400, body, "text/html; charset=utf-8");
}

createServer(async (req, res) => {
  let pathname, u;
  try { u = new URL(req.url, "http://x"); pathname = decodeURIComponent(u.pathname); }
  catch { return serveStatic(req, res, "/404"); }
  if (req.method === "GET" && pathname === "/healthz") return send(res, 200, JSON.stringify({ ok: true }), "application/json");
  if (req.method === "GET" && pathname === "/open") {
    let gif;
    try { gif = readFileSync(join(PUB, "pixel.gif")); }
    catch { return send(res, 404, "no pixel", "text/plain"); }
    const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || (req.socket && req.socket.remoteAddress) || "";
    // plain node http has NO req.query — parse the URL object we already built
    // (clone-lineage bug: siblings log every OPEN as "none"; fixed here 2026-11-28)
    // canonical OPEN JSON line = funnel_aggregate format (was space-delimited "none" lineage) (t_cad1f16e 2026-11-28)
    console.log("OPEN " + SITE + " " + JSON.stringify({ t: ((u && u.searchParams.get("t")) || "").slice(0, 120), ip: ip, ua: (req.headers["user-agent"] || "").slice(0, 60), ts: new Date().toISOString() }));
    res.writeHead(200, {
      "Content-Type": "image/gif", "Content-Length": gif.length,
      "Cache-Control": "no-store, no-cache, no-cache=Set-Cookie, private, max-age=0",
      Expires: "0", Pragma: "no-cache", "X-Robots-Tag": "noindex, nofollow",
    });
    return res.end(gif);
  }
  // canonical CLICK line: funnel_aggregate parses CLICK <label> {json}; c = utm_content (t_cad1f16e 2026-11-28)
  if ((req.url || "").indexOf("utm_") !== -1 && (req.method === "GET" || req.method === "HEAD")) {
    const cq = new URLSearchParams((req.url || "").split("?")[1] || "");
    console.log("CLICK " + SITE + " " + JSON.stringify({ c: (cq.get("utm_content") || "").slice(0, 120), path: pathname.slice(0, 100), ua: (req.headers["user-agent"] || "").slice(0, 60), ts: new Date().toISOString() }));
  }
  if (req.method === "POST" && pathname === "/contact") return handleContact(req, res);
  if (req.method === "POST" && pathname === "/reserve") return handleReservation(req, res);
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "method not allowed", "text/plain");
  serveStatic(req, res, pathname);
}).listen(PORT, () => console.log(`Go Go Mango site on :${PORT}`));
