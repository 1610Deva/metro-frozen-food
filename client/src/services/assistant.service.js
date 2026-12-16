import { api } from "../lib/api";

export async function askAssistant(message, context, branchId, signal) {
  const response = await api("/ai/chat", {
    method: "POST",
    body: { message, context, ...(branchId && { branch_id: branchId }) },
    signal,
    timeout: 36000,
  });
  return response.data;
}
