const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const http = require("node:http");
const { createHash } = require("node:crypto");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
let context, server, crossServer, origin, crossOrigin, extensionId;
let chineseReference, westernReference;
const pages = [];
const errors = [];
const bodyFontGroup = '"SF Pro Text", "Local Replacement Font 1", "PingFang UI SC", "Local Replacement Font 2", "PingFang SC"';
const routes = new Map();
const crossRoutes = new Map();
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath();
function serve(routes) {
  return http.createServer((req, res) => {
    const value = routes.get(req.url.split("?")[0]);
    if (!value) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": value.type || "text/html; charset=utf-8", ...(value.headers || {}) }); res.end(value.text);
  });
}
before(async () => {
  const baseline = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await baseline.newPage();
    await page.setContent('<p id=reference style="font-family:PingFang UI SC">中文</p><p id=western style="font-family:SF Pro Text">ABC</p>');
    chineseReference = await fonts(page, "#reference");
    westernReference = await fonts(page, "#western");
  } finally { await baseline.close(); }
  crossServer = serve(crossRoutes); await new Promise(resolve => crossServer.listen(0, "127.0.0.1", resolve)); crossOrigin = `http://127.0.0.1:${crossServer.address().port}`;
  server = serve(routes); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve)); origin = `http://127.0.0.1:${server.address().port}`;
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "punctuation-mv3-"));
  context = await chromium.launchPersistentContext(profile, { executablePath, headless: true, args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`] });
  context.setDefaultTimeout(5000);
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  extensionId = worker.url().split("/")[2];
  await worker.evaluate(async () => { await chrome.storage.local.set({ settings: { enabled: true, font: "Courier New", cjkMode: "off", groups: ["quotes", "ellipsis", "dashes", "dots", "references"] } }); });
});
after(async () => { await context?.close(); await Promise.all([server && new Promise(r => server.close(r)), crossServer && new Promise(r => crossServer.close(r))]); });
async function pageFor(name, text, headers) {
  routes.set("/" + name, { text, headers });
  const page = await context.newPage(); pages.push(page);
  page.on("pageerror", error => errors.push(name + ": " + error.message));
  await page.goto(origin + "/" + name);
  return page;
}
async function configured(page) {
  await page.waitForFunction(() => [...document.fonts].some(x => x.family.includes("Shared Punctuation Font")));
  await page.evaluate(() => document.fonts.ready);
}
async function fonts(page, selector) {
  await page.evaluate(() => document.fonts.ready);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
  const doc = await cdp.send("DOM.getDocument", { depth: -1, pierce: true });
  let { nodeId } = await cdp.send("DOM.querySelector", { nodeId: doc.root.nodeId, selector });
  if (!nodeId && /^#[\w-]+$/.test(selector)) {
    function find(node) {
      const attrs = node.attributes || [];
      if (attrs.some((x, i) => x === "id" && attrs[i + 1] === selector.slice(1))) return node.nodeId;
      for (const child of [...(node.children || []), ...(node.shadowRoots || []), ...(node.contentDocument ? [node.contentDocument] : [])]) { const found = find(child); if (found) return found; }
    }
    nodeId = find(doc.root);
  }
  const result = (await cdp.send("CSS.getPlatformFontsForNode", { nodeId })).fonts.map(x => ({ family: x.familyName, glyphs: x.glyphCount }));
  await cdp.detach();
  return result.sort((a, b) => a.family.localeCompare(b.family));
}
async function splitFonts(page, selector, body, glyphs = 2) {
  if (["Times New Roman", "Georgia"].includes(body)) {
    assert.deepEqual(await fonts(page, selector), [{ family: body, glyphs: 3 + glyphs }]); return;
  }
  assert.deepEqual(await fonts(page, selector), [{ family: body, glyphs: 3 }, { family: "Courier New", glyphs }].sort((a, b) => a.family.localeCompare(b.family)));
}
test("真实 MV3 字体处理不等待默认字体查询，首屏字体立即预加载且控件补充不重建", async () => {
  const worker = context.serviceWorkers()[0];
  await worker.evaluate(() => {
    fontCache.clear();
    globalThis.originalGetFont = chrome.fontSettings.getFont;
    globalThis.defaultFontFinished = false;
    chrome.fontSettings.getFont = (details, callback) => {
      setTimeout(() => originalGetFont(details, value => { defaultFontFinished = true; callback(value); }), 1200);
    };
  });
  try {
    const page = await pageFor("early-font", '<style>#t{font-family:Arial,sans-serif}</style><p id=t>ABC“”</p>');
    await configured(page);
    assert.equal(await worker.evaluate(() => defaultFontFinished), false);
    await splitFonts(page, "#t", "Arial");
    const face = await page.evaluate(() => { window.startupFace = [...document.fonts][0]; return startupFace.status; });
    assert.equal(face, "loaded");
    await worker.evaluate(() => new Promise(resolve => { const check = () => defaultFontFinished ? resolve() : setTimeout(check, 20); check(); }));
    assert.equal(await page.evaluate(() => [...document.fonts][0] === startupFace), true);
  } finally { await worker.evaluate(() => { chrome.fontSettings.getFont = originalGetFont; }); }
});
test("真实 MV3 首项 Arial 注入标点，Times New Roman 的 sans 后备保留原字形", async () => {
  const page = await pageFor("families", '<style>#a{font-family:Arial,sans-serif;font-size:32px;line-height:1.5}#b{font-family:"Times New Roman",sans-serif}</style><p id=a>ABC“”</p><p id=b>ABC“”</p>');
  await configured(page);
  await splitFonts(page, "#a", "Arial"); await splitFonts(page, "#b", "Times New Roman");
  assert.deepEqual(await page.locator("#a").evaluate(x => ({ text: x.textContent, size: getComputedStyle(x).fontSize, height: getComputedStyle(x).lineHeight })), { text: "ABC“”", size: "32px", height: "48px" });
});
test("纯 CSS 悬停、聚焦、勾选与媒体条件沿用原规则，状态变化不改写样式", async () => {
  const page = await pageFor("states", '<style>#t{font-family:Arial,sans-serif}#t:hover,#t:focus{font-family:"Times New Roman",sans-serif}#c:checked + #t{font-family:Verdana,sans-serif}@media(max-width:600px){#t{font-family:Georgia,sans-serif}}</style><input id=c type=checkbox><button id=t>ABC“”</button>');
  await configured(page); await splitFonts(page, "#t", "Arial");
  const writes = await page.evaluate(() => { window.styleMutations = 0; new MutationObserver(r => window.styleMutations += r.length).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"] }); return window.styleMutations; });
  await page.locator("#t").hover(); await splitFonts(page, "#t", "Times New Roman");
  await page.mouse.move(0, 0); await page.locator("#t").focus(); await splitFonts(page, "#t", "Times New Roman");
  await page.locator("#c").check(); await splitFonts(page, "#t", "Verdana");
  await page.setViewportSize({ width: 500, height: 700 }); await page.locator("#c").uncheck(); await page.locator("#t").evaluate(x => x.blur()); await page.mouse.move(0, 0);
  await splitFonts(page, "#t", "Georgia");
  assert.equal(await page.evaluate(() => window.styleMutations), writes);
});
test("font 简写、变量字体列表、内联优先级与新增元素正确保留正文", async () => {
  const page = await pageFor("inline", '<style>:root{--body-font:Arial,sans-serif}#a{font:italic 32px/2 Arial,sans-serif}#b{font-family:var(--body-font)}</style><div id=a>ABC“”</div><div id=b>ABC“”</div><div id=c style="font-family:Times New Roman,sans-serif!important">ABC“”</div>');
  await configured(page);
  assert.ok((await fonts(page, "#a")).some(x => x.family === "Arial"));
  await splitFonts(page, "#b", "Arial"); await splitFonts(page, "#c", "Times New Roman");
  assert.equal(await page.locator("#c").evaluate(x => x.style.getPropertyPriority("font-family")), "important");
  await page.evaluate(() => document.documentElement.style.setProperty("--body-font", "Verdana,sans-serif"));
  await page.waitForFunction(() => getComputedStyle(document.getElementById("b")).fontFamily.includes("Shared Punctuation Font"));
  await splitFonts(page, "#b", "Verdana");
  await page.evaluate(() => { const x = document.createElement("p"); x.id = "new"; x.style.fontFamily = "Georgia,sans-serif"; x.textContent = "ABC“”"; document.body.append(x); });
    await page.waitForFunction(() => document.getElementById("new").style.fontFamily === "Georgia, sans-serif");
  await splitFonts(page, "#new", "Georgia");
});
test("CSSOM 字体写入、插入、替换与样式文本更新重新前置且不累积", async () => {
  const page = await pageFor("cssom", '<style id=sheet>#t{font-family:Arial,sans-serif}</style><p id=t>ABC“”</p>');
  await configured(page);
  for (const update of [
    'document.getElementById("sheet").sheet.cssRules[0].style.fontFamily="Verdana,sans-serif"',
    'document.getElementById("sheet").sheet.cssRules[0].style.setProperty("font-family","Verdana,sans-serif")',
    'document.getElementById("sheet").sheet.cssRules[0].style.cssText="font-family:Verdana,sans-serif;color:blue"',
    'document.getElementById("sheet").textContent="#t{font-family:Verdana,sans-serif}"',
    'document.getElementById("sheet").sheet.insertRule("#t{font-family:Verdana,sans-serif}",document.getElementById("sheet").sheet.cssRules.length)'
  ]) {
    await page.evaluate(update);
    await page.waitForFunction(() => getComputedStyle(document.getElementById("t")).fontFamily.includes("Shared Punctuation Font"));
    await splitFonts(page, "#t", "Verdana");
  }
  assert.equal(await page.locator("#t").evaluate(x => getComputedStyle(x).fontFamily.split("Shared Punctuation Font").length - 1), 1);
});
test("跨域样式表与带条件的导入在原位置替换，正文级联顺序保留", async () => {
  crossRoutes.set("/import.css", { type: "text/css", text: '#b{font-family:"Times New Roman",sans-serif}#b::before{content:""}' });
  crossRoutes.set("/outer.css", { type: "text/css", text: '@import url("./import.css") layer(imported) supports(display:grid) screen; #a{font-family:Arial,sans-serif} #image{background-image:url("./image.svg")}' });
  crossRoutes.set("/image.svg", { type: "image/svg+xml", text: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' });
  const page = await pageFor("cross", `<style>#a{font-family:Georgia,sans-serif}</style><link rel=stylesheet href="${crossOrigin}/outer.css"><style>#c{font-family:Verdana,sans-serif}</style><p id=a>ABC“”</p><p id=b>ABC“”</p><p id=c>ABC“”</p><div id=image></div>`);
  await configured(page);
  await page.waitForFunction(() => document.querySelector('style[data-spf="stylesheet"]')?.sheet?.cssRules.length > 0);
  await splitFonts(page, "#a", "Arial"); await splitFonts(page, "#b", "Times New Roman"); await splitFonts(page, "#c", "Verdana");
  assert.ok((await page.locator("#image").evaluate(x => getComputedStyle(x).backgroundImage)).includes(crossOrigin + "/image.svg"));
});
test("严格 CSP 下的样式表及专用字体可用", async () => {
  routes.set("/csp.css", { type: "text/css", text: '#t{font-family:Arial,sans-serif}' });
  const page = await pageFor("csp", '<link rel=stylesheet href="/csp.css"><p id=t>ABC“”</p>', { "content-security-policy": "default-src 'self'; style-src 'self'; font-src 'self'; script-src 'none'" });
  await configured(page); await splitFonts(page, "#t", "Arial");
});
test("Shadow DOM、adopted stylesheets 与子框架各自注入", async () => {
  routes.set("/frame", { text: '<style>#t{font-family:Arial,sans-serif}</style><p id=t>ABC“”</p>' });
  const page = await pageFor("shadow", '<div id=host></div><iframe src=/frame></iframe>'); await configured(page);
  await page.evaluate(() => {
    const shadow = document.getElementById("host").attachShadow({ mode: "open" });
    const style = new CSSStyleSheet(); style.replaceSync('p{font-family:Arial,sans-serif}'); shadow.adoptedStyleSheets = [style];
    const p = document.createElement("p"); p.id = "inside"; p.textContent = "ABC“”"; shadow.append(p);
  });
  await page.waitForFunction(() => getComputedStyle(document.getElementById("host").shadowRoot.getElementById("inside")).fontFamily.includes("Shared Punctuation Font"));
  assert.ok(await page.evaluate(() => [...document.fonts].some(x => x.family.includes("Shared Punctuation Font"))));
  await splitFonts(page, "#inside", "Arial");
  const frame = page.frames().find(x => x.url().endsWith("/frame"));
  await frame.waitForFunction(() => getComputedStyle(document.getElementById("t")).fontFamily.includes("Shared Punctuation Font"));
  await page.evaluate(async () => { const s = document.getElementById("host").shadowRoot.adoptedStyleSheets[0]; await s.replace('p{font-family:"Times New Roman",sans-serif}'); });
  assert.ok((await page.locator("#host").evaluate(x => getComputedStyle(x.shadowRoot.getElementById("inside")).fontFamily)).includes("Times New Roman"));
  await splitFonts(page, "#inside", "Times New Roman");
});
test("输入、选择和长文本更新不读取计算字体或改写目标样式", async () => {
  const page = await pageFor("interaction", '<style>textarea,p{font-family:Arial,sans-serif}</style><textarea id=input>ABC“”</textarea><p id=t>ABC“”</p>'); await configured(page);
  await page.evaluate(() => {
    window.computedCalls = 0; window.attributeWrites = 0;
    const native = window.getComputedStyle; window.getComputedStyle = function (...a) { window.computedCalls++; return native.apply(this, a); };
    new MutationObserver(r => window.attributeWrites += r.length).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"] });
  });
  await page.locator("#input").fill('输入“标点” ABC ' + "text ".repeat(5000));
  await page.locator("#input").evaluate(x => x.setSelectionRange(0, 100));
  await page.locator("#t").evaluate(x => { for (let i = 0; i < 100; i++) x.textContent = "ABC“”" + "正文".repeat(10000); });
  await page.waitForTimeout(100);
  assert.deepEqual(await page.evaluate(() => ({ reads: window.computedCalls, writes: window.attributeWrites })), { reads: 0, writes: 0 });
});
test("正文名单原位替换，Song/SimHei 保留，未命中在最后追加苹方 UI", async () => {
  const worker = context.serviceWorkers()[0];
  await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, cjkMode: "replace", cjkFont: "PingFang UI SC" } }); });
  const page = await pageFor("body-names", '<style>#a{font-family:Arial,"HarmonyOS Sans SC",sans-serif}#b{font-family:SimSun,serif}#c{font-family:SimHei,sans-serif}#d{font-family:"Microsoft YaHei",Arial}#e{font-family:"HarmonyOS Sans",Arial}#f{font-family:"HarmonyOS_Sans",Arial}#g{font-family:"PingFang TC","PingFang HK","Microsoft JhengHei","Noto Sans TC","Source Han Sans TW",Arial}</style><p id=a>ABC“”</p><p id=b>中文 ABC</p><p id=c>ABC“”</p><p id=d>中文</p><p id=e>ABC“”</p><p id=f>ABC“”</p><p id=g>ABC“”</p>');
  await configured(page);
  const names = await page.evaluate(() => [...document.styleSheets].flatMap(x => [...x.cssRules]).filter(x => x.selectorText?.startsWith("#")).map(x => x.style.fontFamily));
  assert.equal(names[0], '"Shared Punctuation Font", Arial, ' + bodyFontGroup);
  assert.equal(names[1], 'SimSun, serif');
  assert.equal(names[2], '"Shared Punctuation Font", SimHei, ' + bodyFontGroup);
  assert.equal(names[3], '"Shared Punctuation Font", ' + bodyFontGroup + ', Arial');
  assert.equal(names[4], '"Shared Punctuation Font", "HarmonyOS Sans", Arial, ' + bodyFontGroup);
  assert.equal(names[5], '"Shared Punctuation Font", HarmonyOS_Sans, Arial, ' + bodyFontGroup);
  assert.equal(names[6], '"Shared Punctuation Font", "PingFang TC", "PingFang HK", "Microsoft JhengHei", "Noto Sans TC", "Source Han Sans TW", Arial, ' + bodyFontGroup);
  await splitFonts(page, "#a", "Arial");
  assert.deepEqual(await fonts(page, "#d"), chineseReference);
  await page.locator("#d").evaluate(x => { x.textContent = "ABC中文"; });
  assert.deepEqual(await fonts(page, "#d"), [...westernReference, ...chineseReference].sort((a, b) => a.family.localeCompare(b.family)));
  assert.ok((await fonts(page, "#b")).some(x => x.family === "SimSun"));
});
test("常见 CSS 模板的简中字体栈原位替换，西文与通用字体保留顺序", async () => {
  const page = await pageFor("template-stacks", '<style>#a{font-family:"Helvetica Neue",Helvetica,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","微软雅黑",Arial,sans-serif}#b{font-family:"PingFang SC","Noto Sans CJK SC","Noto Sans SC","Source Han Sans SC","Microsoft YaHei UI","Microsoft YaHei","Hiragino Sans GB","WenQuanYi Micro Hei",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}</style><p id=a>ABC“”</p><p id=b>中文</p>');
  await configured(page);
  const names = await page.evaluate(() => [...document.styleSheets[0].cssRules].map(x => x.style.fontFamily));
  assert.equal(names[0], '"Shared Punctuation Font", "Helvetica Neue", Helvetica, ' + bodyFontGroup + ', Arial');
  assert.equal(names[1], '"Shared Punctuation Font", ' + bodyFontGroup + ', "Segoe UI"');
  assert.deepEqual(await fonts(page, "#b"), chineseReference);
});
test("系统字体与 Apple 文本系列使用 SF Pro Text 和苹方 UI，变量切换保留宋体", async () => {
  const source = await fs.readFile(path.join(root, "shared.js"), "utf8");
  const scope = require("node:vm").createContext({ URL });
  require("node:vm").runInContext(source, scope);
  const names = [...scope.SPF.SYSTEM_FONTS];
  const css = names.map((name, i) => `#f${i}{font-family:${name};font-size:28px}`).join("");
  const page = await pageFor("system-fonts", `<style>${css}:root{--body:SimSun}#v{font-family:var(--body),sans-serif}</style>${names.map((_, i) => `<p id=f${i}>ABC中文“”</p>`).join("")}<p id=v>中文“”</p>`);
  await configured(page);
  const declarations = await page.evaluate(() => [...document.styleSheets[0].cssRules].slice(0, 24).map(x => ({ family: x.style.fontFamily, size: x.style.fontSize })));
  for (const declaration of declarations) assert.deepEqual(declaration, { family: '"Shared Punctuation Font", ' + bodyFontGroup, size: "28px" });
  assert.deepEqual(await fonts(page, "#f0"), [...westernReference, { family: "Courier New", glyphs: 2 }, ...chineseReference].sort((a, b) => a.family.localeCompare(b.family)));
  const variableFamily = () => page.locator("#v").evaluate(x => getComputedStyle(x).fontFamily);
  await page.waitForFunction(() => !getComputedStyle(document.getElementById("v")).fontFamily.includes("PingFang UI SC"));
  assert.ok((await variableFamily()).includes("sans-serif"));
  await page.evaluate(() => document.documentElement.style.setProperty("--body", "Arial"));
  await page.waitForFunction(() => getComputedStyle(document.getElementById("v")).fontFamily.includes("PingFang UI SC"));
  await page.evaluate(() => document.documentElement.style.setProperty("--body", "KaiTi"));
  await page.waitForFunction(() => !getComputedStyle(document.getElementById("v")).fontFamily.includes("PingFang UI SC"));
});
test("正文独有名单与系统后备在原位置使用标点，西文前置可保存为空并恢复", async () => {
  const worker = context.serviceWorkers()[0];
  const saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, font: "Courier New", groups: ["quotes"], cjkMode: "replace", cjkFont: "PingFang UI SC", cjkWesternFont: "Georgia, Arial", punctuationTargets: [], cjkTargets: ["Custom Body", "-apple-system-body"], siteRules: [] } }));
    const page = await pageFor("body-punctuation", '<style>#t{font-family:Custom Body}#later{font-family:Missing Display,-apple-system-body}#prior{font-family:"Times New Roman",-apple-system-body}#v{--body:Custom Body;font-family:var(--body),sans-serif}</style><p id=t>ABC“”</p><p id=later>ABC“”</p><p id=prior>ABC“”</p><p id=v>ABC“”</p>');
    await configured(page);
    for (const id of ["t", "later", "v"]) assert.deepEqual(await fonts(page, "#" + id), [{ family: "Courier New", glyphs: 2 }, { family: "Georgia", glyphs: 3 }]);
    await splitFonts(page, "#prior", "Times New Roman");
    await page.locator("#v").evaluate(node => node.style.setProperty("--body", "SimSun"));
    await page.waitForFunction(() => !getComputedStyle(document.getElementById("v")).fontFamily.includes("Shared Punctuation Font"));
    await page.locator("#v").evaluate(node => node.style.setProperty("--body", "Custom Body"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("v")).fontFamily.includes("Georgia"));
    assert.deepEqual(await fonts(page, "#v"), [{ family: "Courier New", glyphs: 2 }, { family: "Georgia", glyphs: 3 }]);
    const options = await context.newPage();
    try {
      await options.goto("chrome-extension://" + extensionId + "/options.html");
      await options.waitForFunction(() => !document.getElementById("save").disabled);
      assert.equal(await options.locator("#cjk-western-font").inputValue(), "Georgia, Arial");
      await options.locator("#cjk-western-font").fill("");
      await options.locator("#save").click();
      await options.waitForFunction(() => document.getElementById("status").textContent === "已保存");
      await page.waitForFunction(() => !getComputedStyle(document.getElementById("t")).fontFamily.includes("Georgia"));
      await options.reload();
      await options.waitForFunction(() => !document.getElementById("save").disabled);
      assert.equal(await options.locator("#cjk-western-font").inputValue(), "");
      assert.equal(await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings.cjkWesternFont), "");
      await options.locator("#enabled").uncheck();
      await options.locator("#save").click();
      await page.waitForFunction(() => SPF.familyName(getComputedStyle(document.getElementById("t")).fontFamily) === "custom body");
      assert.equal(await page.locator("#t").evaluate(node => SPF.familyName(getComputedStyle(node).fontFamily)), "custom body");
    } finally { await options.close(); await page.close(); }
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});

test("宋体、楷体及仿宋跳过追加，CSSOM 与多层字体变量切换同步更新", async () => {
  const page = await pageFor("non-sans", '<style>:root{--serif:SimSun;--chain:var(--serif);--loop-a:var(--loop-b);--loop-b:var(--loop-a,SimSun)}#a{font-family:Arial,SimSun,serif}#b{font-family:KaiTi,serif}#v{font-family:var(--chain),serif}#loop{font-family:var(--loop-a),serif}#mixed{font-family:Arial,"Microsoft YaHei",SimSun}</style><p id=a>中文“”</p><p id=b>中文“”</p><p id=v>中文“”</p><p id=loop>中文</p><p id=mixed>中文</p><p id=inline style="font-family:FangSong,serif!important">中文“”</p>');
  await configured(page);
  await page.waitForFunction(() => !getComputedStyle(document.getElementById("v")).fontFamily.includes("PingFang UI SC"));
  const names = await page.evaluate(() => Object.fromEntries([...document.styleSheets[0].cssRules].filter(x => x.selectorText?.startsWith("#")).map(x => [x.selectorText, x.style.fontFamily])));
  assert.equal(names["#a"], '"Shared Punctuation Font", Arial, SimSun, serif');
  assert.equal(names["#b"], 'KaiTi, serif');
  assert.match(names["#v"], /^var\(--spf-head-/);
  assert.match(names["#loop"], /^var\(--spf-head-/);
  assert.equal(names["#mixed"], '"Shared Punctuation Font", Arial, ' + bodyFontGroup + ', SimSun');
  assert.equal(await page.locator("#inline").evaluate(x => x.style.fontFamily), 'FangSong, serif');
  assert.equal(await page.locator("#inline").evaluate(x => x.style.getPropertyPriority("font-family")), "important");
  assert.deepEqual(await fonts(page, "#a"), [{ family: "Courier New", glyphs: 2 }, { family: "SimSun", glyphs: 2 }]);
  await page.evaluate(() => document.getElementById("inline").style.setProperty("font-family", "Arial, sans-serif", "important"));
  assert.equal(await page.locator("#inline").evaluate(x => x.style.fontFamily), '"Shared Punctuation Font", Arial, ' + bodyFontGroup);
  await page.evaluate(() => document.getElementById("inline").style.setProperty("font-family", "KaiTi, serif", "important"));
  assert.equal(await page.locator("#inline").evaluate(x => x.style.fontFamily), 'KaiTi, serif');
  for (const [font, appended] of [["Arial", true], ["KaiTi", false], ['"Microsoft YaHei"', true], ["SimSun", false]]) {
    await page.evaluate(value => document.documentElement.style.setProperty("--serif", value), font);
    await page.waitForFunction(expected => getComputedStyle(document.getElementById("v")).fontFamily.includes("PingFang UI SC") === expected, appended);
  }
  assert.deepEqual(await fonts(page, "#v"), [{ family: "SimSun", glyphs: 4 }]);
});
test("仅开启中文正文功能时，变量追加与撤回可反复切换", async () => {
  const worker = context.serviceWorkers()[0];
  const saved = await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, groups: [] } }); return settings; });
  try {
    const page = await pageFor("non-sans-only", '<style>:root{--body:SimSun}#t{font-family:var(--body),serif}</style><p id=t>中文</p>');
    await page.waitForFunction(() => getComputedStyle(document.getElementById("t")).fontFamily.startsWith("SimSun, serif"));
    for (const [font, appended] of [["Arial", true], ["SimSun", false], ["Arial", true], ["FangSong", false]]) {
      await page.evaluate(value => document.documentElement.style.setProperty("--body", value), font);
      await page.waitForFunction(expected => getComputedStyle(document.getElementById("t")).fontFamily.includes("PingFang UI SC") === expected, appended);
    }
    assert.deepEqual(await page.evaluate(() => [...document.fonts].map(face => SPF.familyName(face.family))), ["local replacement font 1", "local replacement font 2"]);
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});
test("中文与转义字体变量的多层依赖更新，布局变量保持原值，关闭后还原", async () => {
  const page = await pageFor("body-variables", '<style>:root{--字体: "Microsoft YaHei";--chain:var(--字体);--布局:"Microsoft YaHei"}#a{font-family:Arial,var(--chain),sans-serif}#b{font-family:var(--字体)}</style><p id=a>ABC“”</p><p id=b>中文</p>');
  await configured(page);
  await page.waitForFunction(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--字体").includes("PingFang UI SC"));
  assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--布局")), '"Microsoft YaHei"');
  await splitFonts(page, "#a", "Arial");
  assert.deepEqual(await fonts(page, "#b"), chineseReference);
  await page.evaluate(() => document.documentElement.style.setProperty("--字体", '"HarmonyOS_Sans_SC"'));
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--字体").includes("PingFang UI SC"));
  const worker = context.serviceWorkers()[0];
  await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, cjkMode: "off" } }); });
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--字体").includes("HarmonyOS_Sans_SC"));
  assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--字体")), '"Microsoft YaHei"');
  assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[1].style.fontFamily), '"Shared Punctuation Font", Arial,var(--chain),sans-serif');
});
test("设置保存、字符组选项、本站关闭及全局关闭完整恢复网站声明", async () => {
  const page = await context.newPage(); pages.push(page); await page.goto(`chrome-extension://${extensionId}/options.html`);
  await page.waitForFunction(() => document.getElementById("status").textContent === "已保存");
  assert.equal(await page.locator("select").count(), 0);
  await page.locator("#font").fill("Courier New"); await page.locator('[data-group="references"]').uncheck(); await page.locator("#extra").fill("※");
  await page.getByRole("button", { name: "保存设置" }).click();
  await page.waitForFunction(() => document.getElementById("status").textContent === "已保存");
  const target = pages.find(page => page.url().endsWith("/families"));
  await page.locator("#add-rule").click(); await page.locator(".domain").fill("127.0.0.1:" + server.address().port); await page.locator('[data-action="off"]').check();
  await page.getByRole("button", { name: "保存设置" }).click();
  await target.waitForFunction(() => ![...document.fonts].some(x => x.family.includes("Shared Punctuation Font")));
  assert.deepEqual(await fonts(target, "#a"), [{ family: "Arial", glyphs: 5 }]);
  const cross = pages.find(x => x.url().endsWith("/cross"));
  assert.equal(await cross.locator("link").evaluate(x => x.sheet.disabled), false);
  await page.locator(".remove").click(); await page.locator("#enabled").uncheck(); await page.getByRole("button", { name: "保存设置" }).click();
  await target.waitForFunction(() => ![...document.fonts].some(x => x.family.includes("Shared Punctuation Font")));
  await page.locator("#enabled").check(); await page.getByRole("button", { name: "保存设置" }).click();
  await configured(target); await splitFonts(target, "#a", "Arial");
});
test("多字体标点按输入顺序选字形，缺失字体和缺字继续尝试后备项", async () => {
  const worker = context.serviceWorkers()[0];
  const saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(async saved => chrome.storage.local.set({ settings: { ...saved, enabled: true, cjkMode: "off", replaceSong: false, replaceKai: false, siteRules: [], font: [...Array.from({ length: 32 }, (_, i) => "Missing Shared Font " + i), "Courier New"].join(","), groups: ["quotes"], extra: "" } }), saved);
    const page = await pageFor("multiple-punctuation", '<style>p{font-family:Arial,sans-serif}</style><p id=t>ABC“”</p>');
    await configured(page);
    await splitFonts(page, "#t", "Arial");
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, font: "Arial, Courier New" } }); });
    await page.waitForFunction(() => [...document.fonts].length === 2 && [...document.fonts].every(font => font.status === "loaded"));
    assert.deepEqual(await fonts(page, "#t"), [{ family: "Arial", glyphs: 5 }]);
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, font: "SF Pro Text, PingFang UI SC", groups: [], extra: "A中" } }); });
    await page.locator("#t").evaluate(node => { node.innerHTML = '<span id=latin>A</span><span id=chinese>中</span><span id=untouched>B</span>'; });
    await page.waitForFunction(() => [...document.fonts].length === 2 && [...document.fonts].every(font => font.status === "loaded"));
    assert.deepEqual(await fonts(page, "#latin"), westernReference.map(font => ({ ...font, glyphs: 1 })));
    assert.deepEqual(await fonts(page, "#chinese"), chineseReference.map(font => ({ ...font, glyphs: 1 })));
    assert.deepEqual(await fonts(page, "#untouched"), [{ family: "Arial", glyphs: 1 }]);
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});
test("多标点字体保留静态字体合成粗体和苹方 UI 变量字重", async () => {
  const worker = context.serviceWorkers()[0];
  const saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(async saved => chrome.storage.local.set({ settings: { ...saved, enabled: true, cjkMode: "off", replaceSong: false, replaceKai: false, siteRules: [], font: "Courier New, Arial", groups: ["quotes"], extra: "" } }), saved);
    const page = await pageFor("punctuation-weights", '<p id=t style="font-family:Arial,sans-serif">“”</p>');
    await configured(page);
    async function raster(reference, weightRange) {
      return page.evaluate(async ({ reference, weightRange }) => {
        const baseline = new FontFace("Weight Reference", `local("${reference}")`, { weight: weightRange, unicodeRange: "U+201C-201D" });
        await baseline.load(); document.fonts.add(baseline);
        const actual = getComputedStyle(document.getElementById("t")).fontFamily;
        const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 128;
        const context = canvas.getContext("2d");
        const hash = (family, weight) => {
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.font = `${weight} 64px ${family}`; context.fillText("“”", 10, 90);
          return [...context.getImageData(0, 0, canvas.width, canvas.height).data].reduce((n, x) => (n * 31 + x) >>> 0, 0);
        };
        const result = [400, 500, 700].map(weight => ({ weight, actual: hash(actual, weight), expected: hash('"Weight Reference"', weight) }));
        document.fonts.delete(baseline);
        return result;
      }, { reference, weightRange });
    }
    const staticWeights = await raster("Courier New", "normal");
    for (const sample of staticWeights) assert.equal(sample.actual, sample.expected, `静态字重 ${sample.weight}`);
    assert.notEqual(staticWeights[0].actual, staticWeights[2].actual);
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, font: "PingFang UI SC, Arial" } }); });
    await page.waitForFunction(() => [...document.fonts].length === 2 && [...document.fonts].every(face => face.status === "loaded"));
    const variableWeights = await raster("PingFang UI SC", "100 900");
    for (const sample of variableWeights) assert.equal(sample.actual, sample.expected, `变量字重 ${sample.weight}`);
    assert.notEqual(variableWeights[0].actual, variableWeights[1].actual);
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});
test("仅启用宋体和楷体时，变量、嵌套回退与开关更新保留最终网站声明", async () => {
  const worker = context.serviceWorkers()[0];
  const saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(async saved => chrome.storage.local.set({ settings: { ...saved, enabled: true, siteRules: [], groups: [], extra: "", cjkMode: "off", replaceSong: true, songFont: "Times New Roman, SimSun", replaceKai: true, kaiFont: "Courier New, KaiTi" } }), saved);
    const page = await pageFor("song-kai", '<style>:root{--song:SimSun;--kai:KaiTi;--chain:var(--song)}#song{font-family:Arial,var(--chain),serif!important}#kai{font-family:var(--kai),serif}#fallback{font-family:var(--missing,var(--next,SimSun)),serif}#fang{font-family:FangSong,serif}</style><p id=song>中文</p><p id=kai>中文</p><p id=fallback>中文</p><p id=fang>中文</p>');
    await page.waitForFunction(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--song").includes("Times New Roman"));
    const rules = () => page.evaluate(() => [...document.styleSheets[0].cssRules].map(rule => rule.style.cssText));
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--song")), '"Times New Roman", "Local Replacement Font 1", "SimSun", "Local Replacement Font 2"');
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--kai")), '"Courier New", "Local Replacement Font 3", "KaiTi", "Local Replacement Font 4"');
    assert.ok((await rules())[3].includes('var(--missing,var(--next,"Times New Roman", "Local Replacement Font 1", "SimSun", "Local Replacement Font 2"))'));
    assert.equal(await page.locator("#fang").evaluate(node => getComputedStyle(node).fontFamily), 'FangSong, serif');
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, replaceKai: false } }); });
    await page.waitForFunction(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--kai") === "KaiTi");
    assert.ok((await rules())[0].includes('"Times New Roman"'));
    await page.evaluate(() => document.styleSheets[0].cssRules[0].style.setProperty("--song", "KaiTi", "important"));
    await page.waitForFunction(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--song") === "KaiTi");
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, replaceSong: false } }); });
    await page.waitForFunction(() => document.styleSheets[0].cssRules[3].style.fontFamily === "var(--missing,var(--next,SimSun)),serif");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--song")), "KaiTi");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyPriority("--song")), "important");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[1].style.getPropertyPriority("font-family")), "important");
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});
test("宋体替换仅处理宋体与 SimSun，其他宋体及动态变量保留网站字体", async () => {
  const worker = context.serviceWorkers()[0];
  const saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  const preserved = ["NSimSun", "STSong", "Songti SC", "新宋体", "华文宋体", "宋体-简", "Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", "思源宋体", "Songti TC"];
  try {
    await worker.evaluate(async saved => chrome.storage.local.set({ settings: { ...saved, enabled: true, siteRules: [], groups: [], extra: "", cjkMode: "off", replaceSong: true, songFont: "PingFang UI SC, PingFang SC", replaceKai: false } }), saved);
    const page = await pageFor("exact-simsun", '<style>:root{--font:SimSun}#variable{font-family:var(--font),serif}#literal{font-family:"宋体",serif}</style><p id=variable>中文</p><p id=literal>中文</p>' + preserved.map((family, i) => `<p id=keep-${i} style='font-family:"${family}",sans-serif'>中文</p>`).join(""));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("variable")).fontFamily.includes("PingFang UI SC"));
    assert.deepEqual(await fonts(page, "#variable"), chineseReference);
    assert.deepEqual(await fonts(page, "#literal"), chineseReference);
    for (const mode of ["off", "replace"]) {
      await worker.evaluate(async cjkMode => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, cjkMode } }); }, mode);
      await page.waitForFunction(() => getComputedStyle(document.getElementById("variable")).fontFamily.includes("PingFang UI SC"));
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[id^="keep-"]')].map(node => SPF.familyList(getComputedStyle(node).fontFamily).map(SPF.familyName))), preserved.map(family => [family.toLowerCase(), "sans-serif"]));
    }
    await page.evaluate(() => document.documentElement.style.setProperty("--font", '"Songti SC"'));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("variable")).fontFamily.startsWith('"Songti SC", serif') && !getComputedStyle(document.getElementById("variable")).fontFamily.includes("PingFang UI SC"));
    await page.evaluate(() => document.documentElement.style.setProperty("--font", '"宋体"'));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("variable")).fontFamily.includes("PingFang UI SC"));
    assert.deepEqual(await fonts(page, "#variable"), chineseReference);
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});
test("真实设置页提示方正新书宋的完整名称，并用所填字体绘制宋体预览", async () => {
  const page = await context.newPage();
  try {
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.waitForFunction(() => document.getElementById("status").textContent === "已保存");
    await page.locator("#replace-song").check();
    await page.locator("#song-font").fill("方正新书宋");
    await page.waitForFunction(() => { const message = document.getElementById("song-font-status").textContent; return message.includes("方正新书宋_GBK") && message.includes("方正新书宋简体"); });
    await page.locator("#song-font").fill("方正新书宋_GBK");
    await page.waitForFunction(() => document.getElementById("song-font-status").textContent === "已找到本机字体。");
    assert.equal(await page.locator("#song-font-status").evaluate(node => node.classList.contains("error")), false);
    assert.deepEqual(await page.locator(".preview-serif").evaluate(node => SPF.familyList(getComputedStyle(node).fontFamily).map(SPF.familyName)), ["times new roman", "方正新书宋_gbk", "local replacement font 1", "serif"]);
    await page.locator(".preview-serif").screenshot();
    assert.ok((await fonts(page, ".preview-serif")).some(font => font.family === "FZNewShuSong-Z10" && font.glyphs > 0));
  } finally { await page.close(); }
});
async function withSerifPage(name, html, run, headers) {
  const worker = context.serviceWorkers()[0];
  const saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(() => chrome.storage.local.set({ settings: { enabled: false } }));
    const references = '<p id=ref-cn style="font-family:SimSun">中文</p><p id=ref-west style="font-family:Georgia">ABC2026</p><p id=ref-shared style="font-family:SimSun">“”</p><p id=ref-west-shared style="font-family:Georgia">“”</p><p id=ref-prior style="font-family:Arial,sans-serif">ABC2026</p><p id=ref-full-western-cn style="font-family:Courier New,SimSun">中文</p>';
    const page = await pageFor(name, html + references, headers);
    const expected = {};
    for (const id of ["cn", "west", "shared", "west-shared", "prior", "full-western-cn"]) expected[id] = await fonts(page, "#ref-" + id);
    await worker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, font: "Arial", groups: ["quotes"], cjkMode: "replace", siteRules: [], replaceSerif: true, serifChinese: "Missing Serif Font, SimSun", serifWestern: "Missing Serif Font, Georgia", serifShared: "chinese" } }));
    await page.waitForFunction(() => [...document.fonts].some(face => SPF.familyName(face.family) === "mixed serif chinese 2" && face.status === "loaded"));
    await page.evaluate(() => document.fonts.ready);
    await run(page, expected, worker);
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
}
test("真实 MV3 的 serif 与宋体自动提取中文同码标点且保留前置字体", async () => {
  await withSerifPage("mixed-serif", '<style>#t{font:italic 700 32px/2 serif!important}#prior{font-family:Arial,serif}#song{font-family:"宋体"}#quoted{font-family:"serif"}</style><div id=t><span id=cn>中文</span><span id=west>ABC2026</span><span id=shared>“”</span></div><div id=prior>ABC2026</div><p id=song>中文</p><p id=quoted>ABC2026</p>', async (page, expected, worker) => {
    for (const id of ["cn", "west", "shared", "prior"]) assert.deepEqual(await fonts(page, "#" + id), expected[id], id);
    assert.deepEqual(await fonts(page, "#song"), expected.cn);
    assert.deepEqual(await page.locator("#t").evaluate(node => ({ size: getComputedStyle(node).fontSize, line: getComputedStyle(node).lineHeight, weight: getComputedStyle(node).fontWeight, style: getComputedStyle(node).fontStyle })), { size: "32px", line: "64px", weight: "700", style: "italic" });
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyPriority("font-family")), "important");
    assert.ok(!(await page.locator("#t").evaluate(node => getComputedStyle(node).fontFamily)).includes("Shared Punctuation Font"));
    assert.ok(!(await page.locator("#quoted").evaluate(node => getComputedStyle(node).fontFamily)).includes("Mixed Serif"));
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, serifShared: "western" } }); });
    await page.waitForFunction(() => [...document.fonts].some(face => SPF.familyName(face.family) === "mixed serif western 2" && face.status === "loaded" && face.unicodeRange === "U+0-10FFFF"));
    assert.deepEqual(await fonts(page, "#shared"), expected.shared);
    assert.deepEqual(await fonts(page, "#cn"), expected.cn);
    assert.deepEqual(await fonts(page, "#west"), expected.west);
  });
});
test("中文字体变量、嵌套 serif 回退、CSSOM 改写与互斥切换恢复最终字体", async () => {
  await withSerifPage("mixed-serif-vars", '<style>:root{--字体:serif;--chain:var(--字体);--layout:4px}#t{font-family:var(--chain)!important}#fallback{font-family:var(--missing,var(--other,SimSun))}</style><div id=t><span id=cn>中文</span><span id=west>ABC2026</span><span id=shared>“”</span></div><p id=fallback>中文</p>', async (page, expected, worker) => {
    await page.waitForFunction(() => getComputedStyle(document.getElementById("t")).fontFamily.includes("Mixed Serif Chinese"));
    assert.ok(!(await page.locator("#t").evaluate(node => getComputedStyle(node).fontFamily)).includes("SF Pro Text"));
    assert.deepEqual(await fonts(page, "#cn"), expected.cn);
    assert.deepEqual(await fonts(page, "#west"), expected.west);
    assert.deepEqual(await fonts(page, "#shared"), expected.shared);
    assert.deepEqual(await fonts(page, "#fallback"), expected.cn);
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--layout")), "4px");
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", "Arial"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("t")).fontFamily.includes('Arial'));
    assert.deepEqual(await fonts(page, "#west"), expected.prior);
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", '"宋体"', "important"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("t")).fontFamily.startsWith('"Mixed Serif Punctuation"'));
    assert.deepEqual(await fonts(page, "#shared"), expected.shared);
    await page.evaluate(() => document.styleSheets[0].cssRules[1].style.setProperty("font-family", "Arial, serif", "important"));
    assert.deepEqual(await fonts(page, "#west"), expected.prior);
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, replaceSerif: false, replaceSong: true, songFont: "KaiTi" } }); });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--字体") === '"宋体"');
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, enabled: false } }); });
    await page.waitForFunction(() => document.styleSheets[0].cssRules[1].style.fontFamily === "Arial, serif");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[1].style.getPropertyPriority("font-family")), "important");
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyPriority("--字体")), "important");
    assert.equal(await page.evaluate(() => [...document.fonts].filter(face => SPF.familyName(face.family).startsWith("mixed serif")).length), 0);
  });
});
test("serif 组合在跨域 CSS、严格 CSP、Shadow DOM 和子框架中实际绘制", async () => {
  crossRoutes.set("/serif.css", { type: "text/css", text: "#cross{font-family:serif}" });
  await withSerifPage("mixed-serif-contexts", `<link rel=stylesheet href="${crossOrigin}/serif.css"><div id=cross><span id=cn>中文</span><span id=west>ABC2026</span></div><div id=host></div><iframe srcdoc='<p id=frame-cn style="font-family:serif">中文</p><p id=frame-west style="font-family:serif">ABC2026</p>'></iframe>`, async (page, expected) => {
    await page.waitForFunction(() => getComputedStyle(document.getElementById("cross")).fontFamily.includes("Mixed Serif"));
    assert.deepEqual(await fonts(page, "#cn"), expected.cn); assert.deepEqual(await fonts(page, "#west"), expected.west);
    await page.evaluate(() => { const shadow = document.getElementById("host").attachShadow({ mode: "closed" }); const sheet = new CSSStyleSheet(); sheet.replaceSync("p{font-family:serif}"); shadow.adoptedStyleSheets = [sheet]; shadow.innerHTML = "<p id=shadow-cn>中文</p><p id=shadow-west>ABC2026</p>"; });
    assert.deepEqual(await fonts(page, "#shadow-cn"), expected.cn); assert.deepEqual(await fonts(page, "#shadow-west"), expected.west);
    const frame = page.frames().find(frame => frame !== page.mainFrame());
    await frame.waitForFunction(() => [...document.fonts].some(face => SPF.familyName(face.family) === "mixed serif chinese 2" && face.status === "loaded"));
    assert.deepEqual(await fonts(page, "#frame-cn"), expected.cn); assert.deepEqual(await fonts(page, "#frame-west"), expected.west);
  }, { "content-security-policy": "script-src 'none'; style-src 'unsafe-inline' http:; font-src 'self'" });
});
test("Times New Roman 只替换西文字体，中文同码标点可选且关闭后恢复", async () => {
  await withSerifPage("times-combination", '<style>:root{--roman:"Times New Roman"}#t{font:italic 700 32px/2 "TIMES NEW ROMAN"!important}#v{font-family:var(--roman)}#prior{font-family:Arial,"Times New Roman"}</style><div id=t><span id=cn>中文</span><span id=west>ABC2026</span><span id=shared>“”</span></div><p id=v>中文</p><p id=prior>ABC2026</p>', async (page, expected, worker) => {
    await page.waitForFunction(() => getComputedStyle(document.getElementById("v")).fontFamily.includes("Mixed Serif"));
    for (const id of ["west", "shared", "prior"]) assert.deepEqual(await fonts(page, "#" + id), expected[id], id);
    assert.ok(!(await page.locator("#v").evaluate(node => getComputedStyle(node).fontFamily)).includes("Mixed Serif Chinese"));
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, serifShared: "western" } }); });
    await page.waitForFunction(() => !getComputedStyle(document.getElementById("t")).fontFamily.includes("Mixed Serif Punctuation"));
    assert.deepEqual(await fonts(page, "#shared"), expected["west-shared"]);
    assert.deepEqual(await fonts(page, "#west"), expected.west);
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[1].style.getPropertyPriority("font-family")), "important");
    await page.evaluate(() => document.styleSheets[0].cssRules[1].style.setProperty("font-family", '"Times New Roman"', "important"));
    assert.deepEqual(await fonts(page, "#shared"), expected["west-shared"]);
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, enabled: false } }); });
    await page.waitForFunction(() => document.styleSheets[0].cssRules[1].style.fontFamily === '"Times New Roman"');
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[1].style.getPropertyPriority("font-family")), "important");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--roman")), '"Times New Roman"');
  });
});
test("TNR 与宋体同时出现时保持顺序，变量的 serif 兜底使用完整组合", async () => {
  const sample = id => `<span id=${id}-cn>中文</span><span id=${id}-west>ABC2026</span><span id=${id}-shared>“”</span>`;
  await withSerifPage("serif-order-fallback", `<style>:root{--both:"Times New Roman",SimSun,serif;--generic:serif;--chain:var(--generic)}#roman{font-family:"Times New Roman",SimSun}#song{font-family:SimSun,"Times New Roman"}#both{font-family:var(--both)}#generic{font-family:var(--chain)}#fallback{font-family:var(--missing,var(--other,serif))}</style>${["roman", "song", "both", "generic", "fallback"].map(id => `<p id=${id}>${sample(id)}</p>`).join("")}`, async (page, expected, worker) => {
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); delete settings.serifShared; await chrome.storage.local.set({ settings }); });
    await page.waitForFunction(() => !getComputedStyle(document.getElementById("roman")).fontFamily.startsWith('"Mixed Serif Punctuation"'));
    for (const id of ["roman", "song", "both", "generic", "fallback"]) {
      assert.deepEqual(await fonts(page, "#" + id + "-cn"), expected.cn, id);
      assert.deepEqual(await fonts(page, "#" + id + "-west"), expected.west, id);
      assert.deepEqual(await fonts(page, "#" + id + "-shared"), expected[["roman", "both"].includes(id) ? "west-shared" : "shared"], id);
    }
    await page.evaluate(() => document.documentElement.style.setProperty("--generic", '"Times New Roman"', "important"));
    await page.waitForFunction(() => !getComputedStyle(document.getElementById("generic")).fontFamily.includes("Mixed Serif Chinese"));
    assert.deepEqual(await fonts(page, "#generic-shared"), expected["west-shared"]);
    await page.evaluate(() => document.documentElement.style.setProperty("--generic", "SimSun", "important"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("generic")).fontFamily.includes("Mixed Serif Chinese"));
    assert.deepEqual(await fonts(page, "#generic-shared"), expected.shared);
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, serifWestern: "Courier New" } }); });
    await page.waitForFunction(() => getComputedStyle(document.getElementById("song")).fontFamily.includes('"Courier New"'));
    assert.deepEqual(await fonts(page, "#song-cn"), expected["full-western-cn"]);
    assert.deepEqual(await fonts(page, "#song-shared"), expected.shared);
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, enabled: false } }); });
    await page.waitForFunction(() => document.styleSheets[0].cssRules[1].style.fontFamily === '"Times New Roman", SimSun');
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--generic")), "SimSun");
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyPriority("--generic")), "important");
  });
});
test("标点只注入含黑体标签的原字体栈，纯 CSS 状态切换保持原字形且没有扫描", async () => {
  const worker = context.serviceWorkers()[0], saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, cjkMode: "off", font: "Courier New", groups: ["quotes"] } }));
    const page = await pageFor("punctuation-tags", '<style>#t{font-family:Arial,sans-serif}#t:hover{font-family:"Times New Roman"}#t:focus{font-family:"Fake Heiti",Arial}#plain{font-family:Arial}#roman{font-family:"Times New Roman"}#tag{font-family:"Fake SANS",Arial}#hei{font-family:"黑体测试",Arial}</style><p id=t tabindex=0>ABC“”</p><p id=plain>ABC“”</p><p id=roman>ABC“”</p><p id=tag>ABC“”</p><p id=hei>ABC“”</p>');
    await configured(page);
    await splitFonts(page, "#t", "Arial"); await splitFonts(page, "#tag", "Arial"); await splitFonts(page, "#hei", "Arial");
    await splitFonts(page, "#plain", "Arial");
    assert.deepEqual(await fonts(page, "#roman"), [{ family: "Times New Roman", glyphs: 5 }]);
    await page.evaluate(() => {
      window.reads = 0; window.writes = 0;
      const native = getComputedStyle; window.getComputedStyle = (...args) => { reads++; return native(...args); };
      new MutationObserver(records => writes += records.length).observe(document, { subtree: true, attributes: true, attributeFilter: ["style"] });
    });
    await page.locator("#t").hover(); assert.deepEqual(await fonts(page, "#t"), [{ family: "Times New Roman", glyphs: 5 }]);
    await page.locator("#t").focus(); await splitFonts(page, "#t", "Arial");
    assert.deepEqual(await page.evaluate(() => ({ reads, writes })), { reads: 0, writes: 0 });
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});
test("仅启用标点时，字体变量继承、状态、嵌套回退与循环依赖按原值筛选并恢复", async () => {
  const worker = context.serviceWorkers()[0], saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, cjkMode: "off", font: "Courier New", groups: ["quotes"] } }));
    const page = await pageFor("punctuation-tag-variables", '<style>:root{--字体:Arial,sans-serif;--chain:var(--字体);--sans-font:"Times New Roman";--a:var(--b);--b:var(--a);--layout:20px}#v{--chain:var(--字体);font-family:var(--chain)}#v:hover{--字体:"Times New Roman"}#child{--字体:"Times New Roman";--chain:var(--字体);font-family:var(--chain)}#fallback{font-family:var(--missing,var(--next,Arial,sans-serif))}#name{font-family:var(--sans-font)}#cycle{font-family:var(--a,Arial,sans-serif)}#backup{font-family:Georgia,var(--chain)}#last{font-family:var(--missing,Georgia),sans-serif}</style><p id=v>ABC“”</p><p id=child>ABC“”</p><p id=fallback>ABC“”</p><p id=name>ABC“”</p><p id=cycle>ABC“”</p><p id=backup>ABC“”</p><p id=last>ABC“”</p>');
    await configured(page);
    await page.waitForFunction(() => getComputedStyle(document.getElementById("v")).fontFamily.includes("Shared Punctuation Font"));
    await splitFonts(page, "#v", "Arial"); await splitFonts(page, "#fallback", "Arial"); await splitFonts(page, "#cycle", "Arial");
    assert.deepEqual(await fonts(page, "#child"), [{ family: "Times New Roman", glyphs: 5 }]);
    assert.deepEqual(await fonts(page, "#name"), [{ family: "Times New Roman", glyphs: 5 }]);
    for (const selector of ["#backup", "#last"]) {
      assert.deepEqual(await fonts(page, selector), [{ family: "Georgia", glyphs: 5 }]);
      assert.equal(await page.locator(selector).evaluate(node => getComputedStyle(node).fontFamily.includes("Shared Punctuation Font")), false);
    }
    await page.locator("#v").hover();
    assert.deepEqual(await fonts(page, "#v"), [{ family: "Times New Roman", glyphs: 5 }]);
    await page.mouse.move(0, 0); await splitFonts(page, "#v", "Arial");
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", '"Times New Roman"', "important"));
    await page.waitForFunction(() => !getComputedStyle(document.getElementById("v")).fontFamily.includes("Shared Punctuation Font"));
    assert.deepEqual(await fonts(page, "#v"), [{ family: "Times New Roman", glyphs: 5 }]);
    await page.evaluate(() => document.documentElement.style.setProperty("--字体", "Arial,sans-serif", "important"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("v")).fontFamily.includes("Shared Punctuation Font"));
    await splitFonts(page, "#v", "Arial");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--layout")), "20px");
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, enabled: false } }); });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--字体") === "Arial,sans-serif");
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyPriority("--字体")), "important");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[0].style.getPropertyValue("--字体")), "Arial,sans-serif");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[4].style.fontFamily), "var(--missing,var(--next,Arial,sans-serif))");
    assert.equal(await page.evaluate(() => [...document.styleSheets[0].cssRules].some(rule => [...rule.style].some(name => name.startsWith("--spf-head-")))), false);
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});
test("中文字体名称从真实 TTC 名称表识别，保存后用同一简中字面绘制", async () => {
  const worker = context.serviceWorkers()[0], saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await context.grantPermissions(["local-fonts"]);
    const page = await context.newPage(); pages.push(page);
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.waitForFunction(() => document.getElementById("status").textContent === "已保存");
    await page.evaluate(() => {
      const native = window.queryLocalFonts;
      window.queryLocalFonts = async () => {
        const fonts = await native();
        const face = fonts.find(font => font.family === "Source Han Serif SC VF" && font.style === "Regular");
        if (!face) throw new Error("缺少本机简中可变思源宋体。");
        return [face];
      };
    });
    await page.locator("#replace-serif").check();
    await page.locator("#serif-chinese").fill("思源宋体 VF");
    await page.locator("#font-library > summary").click();
    await page.locator("#identify-fonts").click();
    await page.waitForFunction(() => !document.getElementById("identify-fonts").disabled, null, { timeout: 15000 });
    assert.ok((await page.locator("#font-index-status").textContent()).startsWith("已识别"), await page.locator("#font-index-status").textContent());
    await page.waitForFunction(() => document.getElementById("serif-chinese-status").textContent === "已找到本机字体。");
    assert.equal(await page.locator("#serif-chinese").inputValue(), "思源宋体 VF");
    await page.getByRole("button", { name: "保存设置" }).click();
    await page.waitForFunction(() => document.getElementById("status").textContent === "已保存");
    const setting = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
    assert.equal(setting.serifChinese, "思源宋体 VF");
    assert.equal(setting.fontAliases["思源宋体 vf"].family, "Source Han Serif SC VF");
    assert.equal(setting.fontAliases["思源宋体 vf"].weight, "250 900");
    const actual = await pageFor("chinese-font-name", '<p id=chinese style="font-family:serif">中文</p>');
    await actual.waitForFunction(() => [...document.fonts].some(face => face.family.includes("Mixed Serif Chinese") && face.status === "loaded"));
    assert.deepEqual(await fonts(actual, "#chinese"), [{ family: "Source Han Serif SC VF", glyphs: 2 }]);
    await page.reload();
    await page.waitForFunction(() => document.getElementById("serif-chinese-status").textContent === "已找到本机字体。");
    assert.equal(await page.locator("#serif-chinese").inputValue(), "思源宋体 VF");
  } finally {
    await context.clearPermissions();
    await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved);
  }
});
test("真实弹窗编辑显式默认端口规则，不新增低优先级同域名规则", async () => {
  const page = await context.newPage(), popup = await context.newPage();
  try {
    await page.goto("chrome-extension://bgihfdaiapfhjcpkaajdcplkkhfhmodg/options.html");
    await page.waitForFunction(() => !document.getElementById("save").disabled);
    await page.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, siteRules: [{ domain: "example.com:443", action: "off" }] } }));
    await popup.addInitScript(() => { chrome.tabs.query = async () => [{ url: "https://example.com/" }]; });
    await popup.goto("chrome-extension://bgihfdaiapfhjcpkaajdcplkkhfhmodg/popup.html");
    await popup.waitForFunction(() => document.getElementById("host").textContent === "example.com");
    await popup.locator('input[name="site-mode"][value="on"]').click();
    await popup.waitForFunction(() => document.getElementById("status").textContent === "已保存");
    const rules = await page.evaluate(async () => (await chrome.storage.local.get("settings")).settings.siteRules);
    assert.equal(rules.length, 1); assert.equal(rules[0].domain, "example.com:443"); assert.equal(rules[0].action, "on");
  } finally { await page.close(); await popup.close(); }
});

test("DeepSeek 前置引号补丁与自定义西文栈绝对前置标点，等宽代码与衬线保留原顺序", async () => {
  const worker = context.serviceWorkers()[0], saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, font: "Courier New", groups: ["quotes"], cjkMode: "replace", cjkFont: "PingFang UI SC", cjkWesternFont: "SF Pro Text", siteRules: [] } }));
    const page = await pageFor("deepseek-quote-patch", `<style>
      @font-face { font-family: quote-cjk-patch; src: local("Times New Roman"); unicode-range: U+2018-2019, U+201C-201D; }
      :root {
        --dsw-font-family: "quote-cjk-patch", "Arial", system-ui, -apple-system, sans-serif;
        --latin-only: "quote-cjk-patch", "Arial";
        --ds-font-family-code: Consolas, Monaco, "DejaVu Sans Mono", monospace;
        --mid: "Microsoft YaHei";
      }
      @property --reg-latin { syntax: "*"; inherits: false; initial-value: quote-cjk-patch, Arial; }
      #ds-body { font-family: var(--dsw-font-family); }
      #ds-latin { font-family: var(--latin-only); }
      #ds-skip { font-family: "Missing Inter", Arial, system-ui, sans-serif; }
      #ds-code { font-family: var(--ds-font-family-code); }
      #ds-code-inline { font-family: Consolas, Monaco, monospace; }
      #ds-serif { font-family: Georgia, sans-serif; }
      #ds-mid { font-family: quote-cjk-patch, Arial, var(--mid), sans-serif; }
      #ds-reg { font-family: var(--reg-latin); }
    </style>
    <p id=ds-body>ABC“”</p>
    <p id=ds-latin>ABC“”</p>
    <p id=ds-skip>ABC“”</p>
    <p id=ds-code>ABC“”</p>
    <p id=ds-code-cn style="font-family:'Missing Mono'">中文</p>
    <p id=ds-code-inline>ABC“”</p>
    <p id=ds-serif>ABC“”</p>
    <p id=ds-mid>ABC“”</p>
    <p id=ds-reg>ABC“”</p>`);
    await configured(page);
    await page.waitForFunction(() => getComputedStyle(document.getElementById("ds-body")).fontFamily.startsWith('"Shared Punctuation Font"'));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("ds-reg")).fontFamily.startsWith('"Shared Punctuation Font"'));
    for (const selector of ["#ds-body", "#ds-latin", "#ds-skip", "#ds-mid", "#ds-reg"]) {
      await splitFonts(page, selector, "Arial");
    }
    const skipFamily = await page.locator("#ds-skip").evaluate(node => getComputedStyle(node).fontFamily);
    assert.ok(skipFamily.startsWith('"Shared Punctuation Font", "Missing Inter", Arial,'));
    assert.equal(skipFamily.split("Shared Punctuation Font").length - 1, 1);
    for (const selector of ["#ds-code", "#ds-code-inline"]) {
      const family = await page.locator(selector).evaluate(node => getComputedStyle(node).fontFamily);
      assert.ok(family.startsWith("Consolas,"), selector + ": " + family);
      assert.ok(family.includes('"Shared Punctuation Font"'), selector + ": " + family);
      assert.deepEqual(await fonts(page, selector), [{ family: "Consolas", glyphs: 5 }]);
    }
    assert.ok((await page.locator("#ds-code-cn").evaluate(node => getComputedStyle(node).fontFamily)).startsWith('"Missing Mono", "Shared Punctuation Font",'));
    assert.deepEqual(await fonts(page, "#ds-code-cn"), chineseReference);
    assert.ok((await page.locator("#ds-serif").evaluate(node => getComputedStyle(node).fontFamily)).startsWith("Georgia,"));
    await splitFonts(page, "#ds-serif", "Georgia");
    // 变量在无衬线、等宽与衬线之间动态切换时同步更新前置状态。
    await page.evaluate(() => document.documentElement.style.setProperty("--dsw-font-family", "Consolas, monospace"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("ds-body")).fontFamily.startsWith("Consolas,"));
    assert.deepEqual(await fonts(page, "#ds-body"), [{ family: "Consolas", glyphs: 5 }]);
    await page.evaluate(() => document.documentElement.style.setProperty("--dsw-font-family", "Georgia, sans-serif"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("ds-body")).fontFamily.startsWith("Georgia,"));
    await splitFonts(page, "#ds-body", "Georgia");
    await page.evaluate(() => document.documentElement.style.setProperty("--dsw-font-family", '"quote-cjk-patch", "Arial", system-ui'));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("ds-body")).fontFamily.startsWith('"Shared Punctuation Font"'));
    await splitFonts(page, "#ds-body", "Arial");
    // 非首项变量切为宋体或等宽代码字体时阻断标点前置。
    await page.evaluate(() => document.documentElement.style.setProperty("--mid", "SimSun"));
    await page.waitForFunction(() => !getComputedStyle(document.getElementById("ds-mid")).fontFamily.includes('"Shared Punctuation Font"'));
    assert.deepEqual(await fonts(page, "#ds-mid"), [{ family: "Arial", glyphs: 3 }, { family: "Times New Roman", glyphs: 2 }]);
    await page.evaluate(() => document.documentElement.style.setProperty("--mid", "Consolas, monospace"));
    await page.waitForFunction(() => !getComputedStyle(document.getElementById("ds-mid")).fontFamily.startsWith('"Shared Punctuation Font"'));
    assert.deepEqual(await fonts(page, "#ds-mid"), [{ family: "Arial", glyphs: 3 }, { family: "Times New Roman", glyphs: 2 }]);
    await page.evaluate(() => document.documentElement.style.setProperty("--mid", '"Microsoft YaHei"'));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("ds-mid")).fontFamily.startsWith('"Shared Punctuation Font"'));
    await splitFonts(page, "#ds-mid", "Arial");
    // 停用后完整恢复原声明并清理所有辅助变量。
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, enabled: false } }); });
    await page.waitForFunction(() => [...document.fonts].every(face => !face.family.includes("Shared Punctuation Font")));
    assert.equal(await page.evaluate(() => [...document.styleSheets[0].cssRules].some(rule => rule.style && [...rule.style].some(name => name.startsWith("--spf-head-")))), false);
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--dsw-font-family")), '"quote-cjk-patch", "Arial", system-ui');
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});

test("DeepSeek 同款 font 简写变量与多层简写链在真实 MV3 中绝对前置标点并保留字号行高", async () => {
  const worker = context.serviceWorkers()[0], saved = await worker.evaluate(async () => (await chrome.storage.local.get("settings")).settings);
  try {
    await worker.evaluate(() => chrome.storage.local.set({ settings: { enabled: true, font: "Courier New", groups: ["quotes"], cjkMode: "replace", cjkFont: "PingFang UI SC", cjkWesternFont: "SF Pro Text", siteRules: [] } }));
    const page = await pageFor("deepseek-font-shorthand", `<style>
      @font-face { font-family: quote-cjk-patch; src: local("Times New Roman"); unicode-range: U+2018-2019, U+201C-201D; }
      :root {
        --dsw-only-shorthand-family: "quote-cjk-patch", "Arial", system-ui, sans-serif;
        --ds-code-family: Consolas, Monaco, monospace;
        --ds-serif-family: Georgia, sans-serif;
      }
      body {
        --dsw-font-markdown-base: 16px/28px var(--dsw-only-shorthand-family);
        --dsw-font-markdown-small: 14px/24px var(--dsw-only-shorthand-family);
        --dsl-title-font: var(--dsw-font-markdown-base);
        --dsw-font-code: 13px/20px var(--ds-code-family);
        --dsw-font-serif: italic 600 18px/30px var(--ds-serif-family);
      }
      .ds-markdown { font: var(--dsw-font-markdown-base); }
      .ds-think .ds-markdown { font: var(--dsw-font-markdown-small); }
      .ds-title { font: var(--dsl-title-font) !important; }
      .ds-direct { font: 500 15px/25px var(--dsw-only-shorthand-family); }
      .ds-fallback { font: var(--missing-card-font, 600 12px/18px var(--dsw-only-shorthand-family)); }
      .ds-code-shorthand { font: var(--dsw-font-code); }
      .ds-serif-shorthand { font: var(--dsw-font-serif); }
    </style>
    <div class=ds-markdown id=md-base>ABC“”</div>
    <div class=ds-think><div class=ds-markdown id=md-small>ABC“”</div></div>
    <div class=ds-title id=md-title>ABC“”</div>
    <div class=ds-direct id=md-direct>ABC“”</div>
    <div class=ds-fallback id=md-fallback>ABC“”</div>
    <div class=ds-code-shorthand id=md-code>ABC“”</div>
    <div class=ds-serif-shorthand id=md-serif>ABC“”</div>`);
    await configured(page);
    await page.waitForFunction(() => getComputedStyle(document.getElementById("md-base")).fontFamily.startsWith('"Shared Punctuation Font"'));
    for (const selector of ["#md-base", "#md-small", "#md-title", "#md-direct", "#md-fallback"]) {
      assert.ok((await page.locator(selector).evaluate(node => getComputedStyle(node).fontFamily)).startsWith('"Shared Punctuation Font"'), selector);
      await splitFonts(page, selector, "Arial");
    }
    assert.deepEqual(await page.locator("#md-base").evaluate(node => ({ size: getComputedStyle(node).fontSize, line: getComputedStyle(node).lineHeight })), { size: "16px", line: "28px" });
    assert.deepEqual(await page.locator("#md-small").evaluate(node => ({ size: getComputedStyle(node).fontSize, line: getComputedStyle(node).lineHeight })), { size: "14px", line: "24px" });
    assert.deepEqual(await page.locator("#md-direct").evaluate(node => ({ weight: getComputedStyle(node).fontWeight, size: getComputedStyle(node).fontSize, line: getComputedStyle(node).lineHeight })), { weight: "500", size: "15px", line: "25px" });
    assert.deepEqual(await page.locator("#md-fallback").evaluate(node => ({ weight: getComputedStyle(node).fontWeight, size: getComputedStyle(node).fontSize, line: getComputedStyle(node).lineHeight })), { weight: "600", size: "12px", line: "18px" });
    assert.ok((await page.locator("#md-code").evaluate(node => getComputedStyle(node).fontFamily)).startsWith("Consolas,"));
    assert.deepEqual(await fonts(page, "#md-code"), [{ family: "Consolas", glyphs: 5 }]);
    assert.ok((await page.locator("#md-serif").evaluate(node => getComputedStyle(node).fontFamily)).startsWith("Georgia,"));
    await splitFonts(page, "#md-serif", "Georgia");
    // 原简写变量本身保持不变，动态修改后立即同步。
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[2].style.getPropertyValue("--dsw-font-markdown-base")), "16px/28px var(--dsw-only-shorthand-family)");
    await page.evaluate(() => document.body.style.setProperty("--dsw-font-markdown-base", "20px/32px Georgia, sans-serif"));
    await page.waitForFunction(() => getComputedStyle(document.getElementById("md-base")).fontFamily.startsWith("Georgia,"));
    await splitFonts(page, "#md-base", "Georgia");
    assert.equal(await page.locator("#md-base").evaluate(node => getComputedStyle(node).fontSize), "20px");
    // 停用后恢复 font 简写及其 !important 优先级，清理全部辅助镜像变量。
    await worker.evaluate(async () => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, enabled: false } }); });
    await page.waitForFunction(() => document.styleSheets[0].cssRules[5].style.getPropertyValue("font") === "var(--dsl-title-font)");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[5].style.getPropertyPriority("font")), "important");
    assert.equal(await page.evaluate(() => document.styleSheets[0].cssRules[3].style.getPropertyValue("font")), "var(--dsw-font-markdown-base)");
    assert.equal(await page.evaluate(() => [...document.styleSheets[0].cssRules].some(rule => rule.style && [...rule.style].some(name => name.startsWith("--spf-head-")))), false);
  } finally { await worker.evaluate(settings => chrome.storage.local.set({ settings }), saved); }
});

test("页面没有扩展运行错误", () => { assert.deepEqual(errors, []); });
