import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { approvedNote, book, chapterId, fakeUrl, magicLinkCode, otherParagraph, passage, proposal, sessionTokens, unapprovedNote, user } from "./fixtures.mjs";

const paragraph = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
const initialChapter = {
  id: chapterId, title: "Capítulo de prueba", kind: "chapter", position: 1, revision: 1,
  content: { type: "doc", content: [paragraph(passage), paragraph(otherParagraph)] },
};
const cards = [approvedNote, unapprovedNote].map((body, index) => ({
  id: "44444444-4444-4444-8444-44444444444" + index,
  node_id: chapterId, kind: "decision", body, excerpt: "Cita que no se debe enviar.",
  start_pos: 1, end_pos: 5, revision: 1, book_nodes: { book_id: book.id },
}));

let chapter = structuredClone(initialChapter);
let providerRequests = [];
let manuscriptWrites = [];
let aiActions = 0;
let aiPaused = false;
let license = null;
// Flows beyond the editor: sign-in by email link, new books, imports, outlines and niche findings.
let otpRequests = [];
let createdBooks = [];
let imports = [];
let outlineWrites = [];
let evidence = [];
let signOuts = 0;
// Closed beta and data deletion.
let refusedOtp = [];
let deletedBooks = [];
let accountDeleted = false;

// The outline AI answers in the JSON shape Storytiva asks for, with the requested chapter count.
function outlineAnswer(input) {
  const brief = JSON.parse(input);
  const variant = (name) => ({ name, chapters: Array.from({ length: brief.count }, (_, index) => ({
    title: `${name} · capítulo ${index + 1}`, summary: `Guía simulada ${index + 1} sobre ${brief.topic}.`,
  })) });
  return JSON.stringify({ variants: [variant("Variante IA uno"), variant("Variante IA dos")] });
}

const base64url = (value) => createHash("sha256").update(value).digest("base64url");

async function jsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
}

const origin = new URL(fakeUrl);
createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, origin);
  const send = (data, status = 200, headers = {}) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
    res.end(JSON.stringify(data));
  };

  try {
    if (pathname === "/__state" && req.method === "GET") return send({ providerRequests, manuscriptWrites, aiActions, license, otpRequests, createdBooks, imports, outlineWrites, evidence, signOuts, refusedOtp, deletedBooks, accountDeleted });
    if (pathname === "/__ai" && req.method === "POST") {
      ({ aiActions = aiActions, aiPaused = aiPaused } = await jsonBody(req));
      return send({ ok: true });
    }
    // A first-time author: the library starts without the fixture book.
    if (pathname === "/__empty-library" && req.method === "POST") {
      deletedBooks = [book.id];
      return send({ ok: true });
    }
    if (pathname === "/__reset" && req.method === "POST") {
      chapter = structuredClone(initialChapter);
      providerRequests = [];
      manuscriptWrites = [];
      aiActions = 0;
      aiPaused = false;
      license = null;
      otpRequests = [];
      createdBooks = [];
      imports = [];
      outlineWrites = [];
      evidence = [];
      signOuts = 0;
      refusedOtp = [];
      deletedBooks = [];
      accountDeleted = false;
      return send({ ok: true });
    }
    // Storytiva Cloud stand-in: only the server's shared secret may call it.
    if (pathname.startsWith("/v1/")) {
      if (req.headers.authorization !== "Bearer story-test-fake-secret") return send({ error: "UNAUTHORIZED" }, 401);
      const limit = license === "pro" ? 500 : 20;
      if (pathname === "/v1/quota" && req.method === "GET") {
        if (searchParams.get("user") !== user.id) return send({ error: "BAD_USER" }, 400);
        return send({ plan: license ?? "free", limit, remaining: Math.max(0, limit - aiActions), enabled: true });
      }
      if (pathname === "/v1/ai" && req.method === "POST") {
        const body = await jsonBody(req);
        if (body.user !== user.id) return send({ error: "BAD_USER" }, 400);
        if (aiPaused) return send({ ok: false, error: "PAUSED" });
        if (aiActions >= limit) return send({ ok: false, error: "QUOTA" });
        providerRequests.push(body);
        aiActions += 1;
        return send({ ok: true, text: body.json ? outlineAnswer(body.input) : proposal, plan: license ?? "free" });
      }
      if (pathname === "/v1/license" && req.method === "POST") {
        const body = await jsonBody(req);
        if (body.key !== "STORY-PRO-KEY-0001") return send({ ok: false, error: "LICENSE_INVALID" });
        license = "pro";
        return send({ ok: true, kind: "pro" });
      }
      if (pathname === "/v1/license" && req.method === "DELETE") { license = null; return send(null, 204); }
    }
    if (pathname === "/auth/v1/user" && req.method === "GET") return send(user);
    // Email link sign-in (PKCE): record the request, then trade the link's code for a session
    // only when the browser presents the verifier whose challenge came with that request.
    if (pathname === "/auth/v1/otp" && req.method === "POST") {
      const body = await jsonBody(req);
      // Like Supabase with sign-ups off: an email without an account gets no link.
      if (body.create_user === false && body.email !== user.email) {
        refusedOtp.push(body.email);
        return send({ code: 422, error_code: "otp_disabled", msg: "Signups not allowed for otp" }, 422);
      }
      otpRequests.push({ email: body.email, redirectTo: searchParams.get("redirect_to"), challenge: body.code_challenge, method: body.code_challenge_method });
      return send({});
    }
    if (pathname === "/auth/v1/logout" && req.method === "POST") {
      signOuts += 1;
      return send(null, 204);
    }
    if (pathname === "/auth/v1/token" && req.method === "POST" && searchParams.get("grant_type") === "pkce") {
      const body = await jsonBody(req);
      const request = otpRequests.at(-1);
      if (body.auth_code !== magicLinkCode || !request || !body.code_verifier
        || base64url(body.code_verifier) !== request.challenge) {
        return send({ code: 400, error_code: "flow_state_not_found", msg: "invalid flow state" }, 400);
      }
      return send({ ...sessionTokens(), user });
    }

    if (req.method === "HEAD") {
      // Journey counts: chapters come from the fixture, the book has no niche findings yet.
      const total = { "/rest/v1/book_nodes": 1, "/rest/v1/book_niche_evidence": evidence.length }[pathname];
      if (total !== undefined) {
        res.writeHead(200, { "Content-Range": total ? `0-${total - 1}/${total}` : `*/0`, "Cache-Control": "no-store" });
        return res.end();
      }
    }
    if (req.method === "GET") {
      const single = req.headers.accept?.includes("vnd.pgrst.object");
      if (pathname === "/rest/v1/books" && searchParams.get("id") === "eq." + book.id) {
        return send(single ? book : [book]);
      }
      if (pathname === "/rest/v1/books" && !searchParams.has("id")) {
        if (deletedBooks.includes(book.id)) return send([]);
        return send([{ ...book, updated_at: "2026-12-01T12:00:00Z" }]); // The library lists the fixture book.
      }
      if (pathname === "/rest/v1/book_imports") {
        const id = searchParams.get("id")?.replace(/^eq\./, "");
        if (id) {
          const found = imports.find((item) => item.import_id === id);
          const row = found && { name: found.source_name, format: found.source_format, source_base64: found.source_data };
          if (single) return row ? send(row) : send({ code: "PGRST116", message: "0 rows" }, 406);
          return send(row ? [row] : []);
        }
        return send(imports.map((item) => ({ id: item.import_id, name: item.source_name })).reverse());
      }
      if (pathname === "/rest/v1/book_niche_evidence") return send([...evidence].reverse());
      if (pathname === "/rest/v1/book_amazon_observations") return send([]);
      if (pathname === "/rest/v1/book_nodes") {
        const chapters = searchParams.get("archived_at") === "not.is.null" ? [] : [chapter];
        const headers = req.headers.prefer?.split(",").some((option) => option.trim() === "count=exact")
          ? { "Content-Range": chapters.length ? "0-0/1" : "*/0" }
          : {};
        return send(single && chapters.length ? chapters[0] : chapters, 200, headers);
      }
      if (["book_positions", "book_node_positions", "book_ideas"].some((table) => pathname === "/rest/v1/" + table)) return send([]);
      if (pathname === "/rest/v1/book_memory") return send(cards);
    }
    if (req.method === "DELETE" && pathname === "/rest/v1/books") {
      const id = searchParams.get("id")?.replace(/^eq\./, "");
      if (id !== book.id) return send([]);
      deletedBooks.push(id);
      return send([{ id }]);
    }
    if (req.method === "POST") {
      if (pathname === "/rest/v1/rpc/delete_my_account") {
        accountDeleted = true;
        return send(null, 204);
      }
      if (pathname === "/rest/v1/book_node_positions" || pathname === "/rest/v1/book_positions") return send(null, 201);
      if (pathname === "/rest/v1/rpc/create_book_with_first_chapter") {
        createdBooks.push(await jsonBody(req));
        return send(book.id); // Opens the fixture book: the editor is covered by its own tests.
      }
      if (pathname === "/rest/v1/rpc/import_book_draft") {
        const write = await jsonBody(req);
        if (write.target_book_id !== book.id) return send({ message: "BOOK_NOT_FOUND" }, 400);
        if (imports.some((item) => item.import_id === write.import_id)) return send(0);
        imports.push(write);
        return send(write.chapters.length);
      }
      if (pathname === "/rest/v1/rpc/append_outline_chapters") {
        const write = await jsonBody(req);
        if (write.target_book_id !== book.id) return send({ message: "BOOK_NOT_FOUND" }, 400);
        outlineWrites.push(write);
        return send(write.chapters.length);
      }
      if (pathname === "/rest/v1/book_niche_evidence") {
        const row = { ...(await jsonBody(req)), id: randomUUID() };
        evidence.push(row);
        return send(req.headers.accept?.includes("vnd.pgrst.object") ? { id: row.id } : [{ id: row.id }], 201);
      }
      if (pathname === "/rest/v1/rpc/recover_book_node") {
        const write = await jsonBody(req);
        if (write.target_node_id !== chapterId || write.expected_revision !== chapter.revision) {
          return send({ message: "REVISION_CONFLICT" }, 409);
        }
        manuscriptWrites.push(write.recovered_content);
        chapter = { ...chapter, content: write.recovered_content, revision: chapter.revision + 1 };
        return send(chapter.revision);
      }
      if (pathname === "/rest/v1/rpc/save_book_node") {
        const write = await jsonBody(req);
        if (write.target_node_id !== chapterId || write.expected_revision !== chapter.revision) {
          return send({ message: "REVISION_CONFLICT" }, 409);
        }
        manuscriptWrites.push(write.new_content);
        chapter = { ...chapter, content: write.new_content, revision: chapter.revision + 1 };
        return send([{ revision: chapter.revision, snapshot_created: false }]);
      }
    }
    return send({ error: "Unimplemented test fixture: " + req.method + " " + pathname }, 404);
  } catch (error) {
    console.error(error);
    return send({ error: "Test fixture failed" }, 500);
  }
}).listen(Number(origin.port), origin.hostname);
