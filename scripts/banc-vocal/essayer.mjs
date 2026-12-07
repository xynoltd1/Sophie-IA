import pw from "/opt/npm-tools/node_modules/playwright/index.js";
const { chromium } = pw;
const nav = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const ctx = await nav.newContext({ permissions: ["microphone"] });
const page = await ctx.newPage();
const erreursPage = [];
page.on("pageerror", (e) => erreursPage.push(e.message));
await page.goto("about:blank");
await page.addScriptTag({ path: "/tmp/banc.js" });
console.log("greffon charge :", await page.evaluate(() => window.__pret === true));
const journal = await page.evaluate(
  ([cle, id, ov]) => window.__essai(cle, id, ov),
  ["cle-publique-bidon", "bdeff056-a73e-4888-ad5b-c6ad36c2d7ac", { variableValues: { entreprise: "Cabinet test" }, metadata: { essaiId: "11111111-1111-1111-1111-111111111111" } }],
);
console.log("erreurs de page :", erreursPage.slice(0, 2));
console.log(JSON.stringify(journal, null, 1).slice(0, 1200));
await nav.close();
