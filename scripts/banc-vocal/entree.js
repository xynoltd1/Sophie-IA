import Vapi from "@vapi-ai/web";
window.__essai = async function (cle, assistantId, overrides) {
  const journal = [];
  const client = new Vapi(cle);
  client.on("error", (e) => journal.push({ type: "error", brut: e }));
  client.on("call-start-failed", (e) => journal.push({ type: "call-start-failed", brut: e }));
  try {
    await client.start(assistantId, overrides);
  } catch (e) {
    journal.push({ type: "throw", message: e?.message ?? String(e) });
  }
  await new Promise((r) => setTimeout(r, 4000));
  return JSON.parse(JSON.stringify(journal, (k, v) => (v instanceof Error ? { message: v.message } : v)));
};
window.__pret = true;
