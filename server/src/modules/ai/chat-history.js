import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import prisma from "../../lib/prisma.js";

export const chatUuid = z.uuid().transform(value => value.toLowerCase());
const pageSize = 20;
const sessionSelect = { id: true, updatedAt: true };
const messageSelect = { id: true, content: true, createdAt: true, responsePayload: true };

export class ChatError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const missing = () => new ChatError(404, "CHAT_NOT_FOUND", "Percakapan atau pesan tidak ditemukan.");
const stale = () => new ChatError(409, "CHAT_STALE", "Percakapan berubah. Muat ulang sebelum mengirim pesan.");
const collision = () => new ChatError(409, "CHAT_REQUEST_CONFLICT", "Kunci pengiriman tidak dapat digunakan.");
const readOptions = { isolationLevel: "RepeatableRead" };
const recent = [{ createdAt: "desc" }, { id: "desc" }];
const version = session => session.updatedAt.toISOString();
const envelope = (session, turn) => ({ sessionId: session.id, version: version(session), turn });
const turnView = (question, reply) => ({
  id: question.id, message: question.content, createdAt: question.createdAt, data: reply.responsePayload,
});

async function owned(db, userId, id) {
  const session = await db.aiChatSession.findFirst({ where: { id, userId }, select: sessionSelect });
  if (!session) throw missing();
  return session;
}

function intentHash(input) {
  const { sessionId, expectedVersion, message, branch_id, latitude, longitude } = input;
  return createHash("sha256").update(JSON.stringify([
    sessionId, expectedVersion, message, branch_id ?? null, latitude ?? null, longitude ?? null,
  ])).digest("hex");
}

async function findExchange(db, userId, id, hash) {
  const question = await db.aiChatMessage.findFirst({
    where: { id, role: "USER", session: { userId } },
    select: { ...messageSelect, session: { select: sessionSelect } },
  });
  if (!question) return null;
  const metadata = question.responsePayload;
  if (!metadata?.replyId || (hash && hash !== metadata.intentHash)) throw collision();
  const reply = await db.aiChatMessage.findFirst({
    where: { id: metadata.replyId, sessionId: question.session.id, role: "ASSISTANT" }, select: messageSelect,
  });
  if (!reply) throw collision();
  return envelope({ ...question.session, updatedAt: reply.createdAt }, turnView(question, reply));
}

export function recoverExchange(userId, requestId, db = prisma) {
  return db.$transaction(async tx => {
    const result = await findExchange(tx, userId, requestId);
    if (!result) throw missing();
    return result;
  }, readOptions);
}

export function listSessions(userId, page, db = prisma) {
  return db.$transaction(async tx => {
    const rows = await tx.aiChatSession.findMany({
      where: { userId }, orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize, take: pageSize + 1,
      select: { ...sessionSelect, messages: {
        where: { role: "USER" }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 1, select: { content: true },
      } },
    });
    return { page, hasMore: rows.length > pageSize, sessions: rows.slice(0, pageSize).map(row => ({
      id: row.id, updatedAt: row.updatedAt, title: row.messages[0]?.content.slice(0, 80) || "Percakapan",
    })) };
  }, readOptions);
}

export function loadSession(userId, id, before, db = prisma) {
  return db.$transaction(async tx => {
    const session = await owned(tx, userId, id);
    const rows = await tx.aiChatMessage.findMany({
      where: { sessionId: id, role: "USER", ...(before && { createdAt: { lt: new Date(before) } }) },
      orderBy: recent, take: pageSize + 1, select: messageSelect,
    });
    const questions = rows.slice(0, pageSize);
    const ids = questions.flatMap(row => row.responsePayload?.replyId ? [row.responsePayload.replyId] : []);
    const replies = ids.length ? await tx.aiChatMessage.findMany({
      where: { sessionId: id, role: "ASSISTANT", id: { in: ids } }, select: messageSelect,
    }) : [];
    const byId = new Map(replies.map(reply => [reply.id, reply]));
    return {
      sessionId: id, version: version(session), nextBefore: rows.length > pageSize
        ? questions.at(-1).createdAt.toISOString() : null,
      turns: questions.reverse().flatMap(question => {
        const reply = byId.get(question.responsePayload?.replyId);
        return reply ? [turnView(question, reply)] : [];
      }),
    };
  }, readOptions);
}

export function prepareExchange(userId, input, db = prisma) {
  const hash = intentHash(input);
  return db.$transaction(async tx => {
    const replay = await findExchange(tx, userId, input.requestId, hash);
    if (replay) return { replay };
    if (!input.sessionId) return { hash, context: {} };
    const session = await owned(tx, userId, input.sessionId);
    if (version(session) !== input.expectedVersion) throw stale();
    const last = await tx.aiChatMessage.findFirst({
      where: { sessionId: session.id, role: "ASSISTANT" }, orderBy: recent, select: { responsePayload: true },
    });
    return { hash, context: last?.responsePayload?.context ?? {} };
  }, readOptions);
}

export async function persistExchange(userId, input, hash, data, db = prisma) {
  try {
    return await db.$transaction(async tx => {
      const replay = await findExchange(tx, userId, input.requestId, hash);
      if (replay) return replay;
      let session;
      let createdAt = new Date();
      if (input.sessionId) {
        const previous = await owned(tx, userId, input.sessionId);
        if (version(previous) !== input.expectedVersion) throw stale();
        // Preserve strict message and revision ordering even within one clock tick.
        createdAt = new Date(Math.max(Date.now(), previous.updatedAt.getTime() + 1));
        session = { id: previous.id, updatedAt: new Date(createdAt.getTime() + 1) };
        const claimed = await tx.aiChatSession.updateMany({
          where: { id: previous.id, userId, updatedAt: previous.updatedAt }, data: { updatedAt: session.updatedAt },
        });
        if (claimed.count !== 1) throw stale();
      } else {
        session = await tx.aiChatSession.create({
          data: { userId, createdAt, updatedAt: new Date(createdAt.getTime() + 1) }, select: sessionSelect,
        });
      }
      const replyId = randomUUID();
      const question = await tx.aiChatMessage.create({ data: {
        id: input.requestId, sessionId: session.id, role: "USER", content: input.message,
        createdAt, responsePayload: { intentHash: hash, replyId },
      }, select: messageSelect });
      const reply = await tx.aiChatMessage.create({ data: {
        id: replyId, sessionId: session.id, role: "ASSISTANT", content: data.answer,
        createdAt: session.updatedAt, responsePayload: data,
      }, select: messageSelect });
      return envelope(session, turnView(question, reply));
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error.code !== "P2002" && error.code !== "P2034") throw error;
    const replay = await findExchange(db, userId, input.requestId, hash);
    if (replay) return replay;
    throw error.code === "P2002" ? collision() : stale();
  }
}
