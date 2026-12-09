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
let aiSpent = 0;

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
    if (pathname === "/__state" && req.method === "GET") return send({ providerRequests, manuscriptWrites, aiActions, aiSpent });
    if (pathname === "/__ai" && req.method === "POST") {
      ({ aiActions = aiActions, aiSpent = aiSpent } = await jsonBody(req));
      return send({ ok: true });
    }
    if (pathname === "/__reset" && req.method === "POST") {
      chapter = structuredClone(initialChapter);
      providerRequests = [];
      manuscriptWrites = [];
      aiActions = 0;
      aiSpent = 0;
      return send({ ok: true });
    }
    if (pathname.startsWith("/ai/run/@cf/openai/") && req.method === "POST") {
      if (req.headers.authorization !== "Bearer story-test-fake-key") return send({ error: "Unexpected test credential" }, 400);
      providerRequests.push({ model: pathname.slice("/ai/run/".length), ...(await jsonBody(req)) });
      return send({ success: true, result: {
        choices: [{ message: { role: "assistant", content: proposal } }],
        usage: { prompt_tokens: 200, completion_tokens: 40 },
      } });
    }
    // Hosted AI budget: only the server's secret key may call these functions.
    if (pathname.startsWith("/rest/v1/rpc/ai_") && req.method === "POST") {
      if (req.headers.apikey !== "story-test-fake-secret") return send({ message: "permission denied" }, 401);
      const args = await jsonBody(req);
      const fn = pathname.slice("/rest/v1/rpc/".length);
      if (fn === "ai_spent") return send(aiSpent);
      if (fn === "ai_reserve") {
        if (aiActions >= args.p_limit) return send({ code: "P0001", message: "AI_QUOTA" }, 400);
        aiActions += 1;
        return send(aiActions);
      }
      if (fn === "ai_release") { aiActions = Math.max(0, aiActions - 1); return send(null, 204); }
      if (fn === "ai_charge") { aiSpent += args.p_usd; return send(aiSpent); }
    }
    if (pathname === "/auth/v1/user" && req.method === "GET") return send(user);

    if (req.method === "GET") {
      const single = req.headers.accept?.includes("vnd.pgrst.object");
      if (pathname === "/rest/v1/books" && searchParams.get("id") === "eq." + book.id) {
        return send(single ? book : [book]);
      }
      if (pathname === "/rest/v1/book_nodes") {
        return send(searchParams.get("archived_at") === "not.is.null" ? [] : single ? chapter : [chapter]);
      }
      if (pathname === "/rest/v1/ai_usage") {
        const row = aiActions ? { actions: aiActions } : null;
        return send(single ? row : row ? [row] : []);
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
