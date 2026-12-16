import { createServer } from "node:http";
import { approvedNote, book, chapterId, fakeUrl, otherParagraph, passage, proposal, unapprovedNote, user } from "./fixtures.mjs";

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
    if (pathname === "/__state" && req.method === "GET") return send({ providerRequests, manuscriptWrites, aiActions, license });
    if (pathname === "/__ai" && req.method === "POST") {
      ({ aiActions = aiActions, aiPaused = aiPaused } = await jsonBody(req));
      return send({ ok: true });
    }
    if (pathname === "/__reset" && req.method === "POST") {
      chapter = structuredClone(initialChapter);
      providerRequests = [];
      manuscriptWrites = [];
      aiActions = 0;
      aiPaused = false;
      license = null;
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
        return send({ ok: true, text: proposal, plan: license ?? "free" });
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

    if (req.method === "HEAD") {
      // Journey counts: chapters come from the fixture, the book has no niche findings yet.
      const total = { "/rest/v1/book_nodes": 1, "/rest/v1/book_niche_evidence": 0 }[pathname];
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
    if (req.method === "POST") {
      if (pathname === "/rest/v1/book_node_positions" || pathname === "/rest/v1/book_positions") return send(null, 201);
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
