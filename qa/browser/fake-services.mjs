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

async function jsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString());
}

const origin = new URL(fakeUrl);
createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, origin);
  const send = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(data));
  };

  try {
    if (pathname === "/__state" && req.method === "GET") return send({ providerRequests, manuscriptWrites });
    if (pathname === "/__reset" && req.method === "POST") {
      chapter = structuredClone(initialChapter);
      providerRequests = [];
      manuscriptWrites = [];
      return send({ ok: true });
    }
    if (pathname === "/v1/responses" && req.method === "POST") {
      if (req.headers.authorization !== "Bearer story-test-fake-key") return send({ error: "Unexpected test credential" }, 400);
      providerRequests.push(await jsonBody(req));
      return send({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: proposal }] }] });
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
        return send(searchParams.get("archived_at") === "not.is.null" ? [] : single ? chapter : [chapter]);
      }
      if (["book_positions", "book_node_positions", "book_ideas"].some((table) => pathname === "/rest/v1/" + table)) return send([]);
      if (pathname === "/rest/v1/book_memory") return send(cards);
    }
    if (req.method === "POST") {
      if (pathname === "/rest/v1/book_node_positions" || pathname === "/rest/v1/book_positions") return send(null, 201);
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
