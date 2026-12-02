const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const scope = vm.createContext({ URL, navigator });
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "shared.js"), "utf8"), scope);
const S = scope.SPF;

test("默认字符包括共用标点，正文与英文标点由独立选项控制", () => {
  const chars = S.characters({}).join("");
  for (const c of "“”‘’…—·•※§¶†‡") assert.ok(chars.includes(c), c);
  for (const c of "ABC中文0123\"'") assert.ok(!chars.includes(c), c);
});
test("Unicode 范围合并连续码位，支持补充平面并忽略空白与孤立代理", () => {
  assert.equal(S.unicodeRange({ groups: [], extra: "ABCBA 😀\uD800\n" }), "U+0041-0043,U+1F600");
  assert.equal(S.fontFaces({ groups: [], extra: "", cjkMode: "off" }).length, 0);
  assert.ok(S.localFontSources('Font"\\Name').includes('local("Font\\22 \\5c Name")'));
});
test("前置专用字体保留原列表，重复处理与全局关键字保持原义", () => {
  const family = 'Arial, "Times New Roman", sans-serif';
  const options = { cjkMode: "off" };
  assert.equal(S.prepend(family, options), S.prefix + family);
  assert.equal(S.prepend(S.prepend(family)), S.prepend(family));
  for (const value of ["", "inherit", "initial", "unset", "revert", "revert-layer"]) assert.equal(S.prepend(value, options), value);
});
test("站点规则匹配子域名、显式端口、默认端口与相同规则顺序", () => {
  const rules = Array.from({ length: 501 }, (_, i) => ({ domain: "site" + i + ".example.com" }));
  assert.equal(S.normalize({ siteRules: rules }).siteRules.length, rules.length);
  const settings = { enabled: true, font: "Arial", siteRules: [
    { domain: "example.com", action: "off" },
    { domain: "sub.example.com", action: "on", font: "Courier New" },
    { domain: "sub.example.com:443", action: "off" }
  ] };
  assert.equal(S.effective(settings, "https://example.com").enabled, false);
  assert.equal(S.effective(settings, "http://sub.example.com").font, "Courier New");
  assert.equal(S.effective(settings, "https://sub.example.com").enabled, false);
  assert.equal(S.effective(settings, "https://evil-example.com").enabled, true);
  assert.equal(S.effective({ siteRules: [{ domain: "example.com", action: "off" }, { domain: "example.com", action: "on" }] }, "https://example.com").enabled, false);
  for (const name of ["example.com:abc", "example.com:99999", "bad host", "ftp://example.com", "http://u:p@example.com"]) assert.equal(S.parseDomain(name), null, name);
  assert.equal(S.parseDomain("[::1]:8080").port, "8080");
  for (const value of ["foo*.example.com", "**.example.com", "*"]) assert.equal(S.parseDomain(value), null);
  assert.equal(S.parseDomain("*.example.com").host, "example.com");
  assert.equal(S.parseDomain("https://example.com/a:b?q=search*").host, "example.com");
  for (const value of ["HTTPS://EXAMPLE.COM:443/path?q=font#body", "https://example.com:443/path?q=font#body"]) {
    assert.equal(S.parseDomain(value).host, "example.com");
    assert.equal(S.parseDomain(value).port, "443");
  }
});
test("正文原位替换与后备补充保留原字体顺序，中文衬线阻止追加", () => {
  const options = { groups: [] };
  const group = ["sf pro text", "local replacement font 1", "pingfang ui sc", "local replacement font 2", "pingfang sc"];
  for (const name of ["Microsoft YaHei", "Noto Sans SC", "HarmonyOS Sans SC", "HarmonyOS_Sans_SC"]) {
    assert.deepEqual([...S.familyList(S.chineseFamilies('"' + name + '", Arial', options))].map(S.familyName), [...group, "arial"]);
  }
  for (const name of ["HarmonyOS Sans", "HarmonyOS_Sans", "HarmonyOS Sans TC", "PingFang TC", "Noto Sans TC", "MiSans", "SimHei"]) {
    assert.deepEqual([...S.familyList(S.chineseFamilies('"' + name + '", Arial', options))].map(S.familyName), [name.toLowerCase(), "arial", ...group]);
  }
  for (const family of ["SimSun", "NSimSun", "STSong", "Songti SC", "宋体", "方正书宋", "KaiTi", "STKaiti", "楷体", "FangSong", "仿宋", "Noto Serif CJK SC", "Source Han Serif CN", "generic(kai)", "generic(fangsong)", "var(--body, var(--backup, SimSun))"]) {
    const value = 'Arial, ' + (family.includes("(") ? family : '"' + family + '"') + ', serif';
    assert.equal(S.chineseFamilies(value, options), value, family);
    assert.equal(S.prepend(value, {}), S.prefix + value, family);
  }
  assert.deepEqual([...S.familyList(S.chineseFamilies('Arial, "Microsoft YaHei", SimSun', options))].map(S.familyName), ["arial", ...group, "simsun"]);
  assert.deepEqual([...S.familyList(S.chineseFamilies('"PingFang TC", Arial', { ...options, cjkTargets: ["PingFang TC"] }))].map(S.familyName), [...group, "arial"]);
  assert.equal(S.chineseFamilies('"Microsoft YaHei", Arial', { cjkMode: "off" }), '"Microsoft YaHei", Arial');
});

test("正文组带入标点时在非衬线非等宽声明中绝对前置，西文前置可多项或留空，衬线首项继续优先", () => {
  const options = { punctuationTargets: [], cjkTargets: ["Custom Body", "-apple-system-body"], cjkWesternFont: "Arial, Helvetica Neue" };
  for (const [value, expected] of [
    ["Custom Body", ["shared punctuation font", "arial", "local replacement font 1", "helvetica neue", "local replacement font 2", "pingfang ui sc", "local replacement font 3", "pingfang sc"]],
    ["-apple-system-body", ["shared punctuation font", "arial", "local replacement font 1", "helvetica neue", "local replacement font 2", "pingfang ui sc", "local replacement font 3", "pingfang sc"]],
    ['"Times New Roman", -apple-system-body', ["times new roman", "shared punctuation font", "arial", "local replacement font 1", "helvetica neue", "local replacement font 2", "pingfang ui sc", "local replacement font 3", "pingfang sc"]],
    ["Unlisted", ["shared punctuation font", "unlisted", "arial", "local replacement font 1", "helvetica neue", "local replacement font 2", "pingfang ui sc", "local replacement font 3", "pingfang sc"]]
  ]) assert.deepEqual([...S.familyList(S.prepend(value, options))].map(S.familyName), expected);
  assert.deepEqual([...S.familyList(S.prepend("Custom Body", { ...options, cjkWesternFont: "" }))].map(S.familyName), ["shared punctuation font", "pingfang ui sc", "local replacement font 1", "pingfang sc"]);
  assert.deepEqual([...S.familyList(S.prepend("Custom Body", { ...options, groups: [] }))].map(S.familyName), ["arial", "local replacement font 1", "helvetica neue", "local replacement font 2", "pingfang ui sc", "local replacement font 3", "pingfang sc"]);
  assert.deepEqual([...S.familyList(S.chineseFamilies('"Microsoft YaHei", sans-serif', { cjkFont: "Custom Chinese", cjkWesternFont: "Custom Western" }))].map(S.familyName), ["shared punctuation font", "custom western", "local replacement font 1", "custom chinese", "local replacement font 2"]);
  assert.equal(S.normalize({}).cjkWesternFont, "SF Pro Text");
  assert.equal(S.normalize({ cjkWesternFont: "" }).cjkWesternFont, "");
});

test("已保存的旧默认名单迁移，增删过的名单与显式空名单保持原样", () => {
  const old = [
    "Microsoft YaHei", "Microsoft YaHei UI", "微软雅黑", "微软雅黑 UI",
    "Microsoft JhengHei", "Microsoft JhengHei UI", "微軟正黑體", "微軟正黑體 UI",
    "HarmonyOS Sans SC", "HarmonyOS_Sans_SC", "MiSans", "MiSans VF", "OPPO Sans", "OPPOSans",
    "PingFang SC", "PingFang TC", "PingFang HK", "PingFang UI SC", "苹方", "苹方-简", "苹方-繁", "苹方-港",
    "Hiragino Sans GB", "冬青黑体简体中文",
    "Noto Sans SC", "Noto Sans TC", "Noto Sans HK", "Noto Sans CJK SC", "Noto Sans CJK TC", "Noto Sans CJK HK",
    "Source Han Sans SC", "Source Han Sans CN", "Source Han Sans TC", "Source Han Sans TW", "Source Han Sans HK", "Source Han Sans HC",
    "SourceHanSansSC", "SourceHanSansCN", "SourceHanSansTC", "SourceHanSansTW", "SourceHanSansHK", "SourceHanSansHC",
    "思源黑体", "思源黑体 CN", "思源黑体 SC", "思源黑體", "思源黑體 TC", "思源黑體 HK"
  ];
  assert.deepEqual([...S.normalize({ cjkTargets: old }).cjkTargets], [...S.DEFAULT_TARGETS]);
  const beforeSC = [...old, "HarmonyOS Sans", "HarmonyOS Sans TC", "HarmonyOS Sans HK", "HarmonyOS_Sans", "HarmonyOS_Sans_TC"];
  assert.deepEqual([...S.normalize({ cjkTargets: beforeSC.reverse().map(x => x.toLowerCase()) }).cjkTargets], [...S.DEFAULT_TARGETS]);
  assert.deepEqual([...S.normalize({ cjkTargets: [...S.CHINESE_FONTS] }).cjkTargets], [...S.DEFAULT_TARGETS]);
  for (const custom of [[], old.slice(1), [...old, "Design Font"], [...old.slice(1), "Design Font"]]) {
    assert.deepEqual([...S.normalize({ cjkTargets: custom }).cjkTargets], custom);
  }
});
test("系统无衬线与 Apple 文本样式原位替换，中文衬线栈保留系统回退", () => {
  const group = '"SF Pro Text", "Local Replacement Font 1", "PingFang UI SC", "Local Replacement Font 2", "PingFang SC"';
  for (const name of S.SYSTEM_FONTS) {
    assert.equal(S.chineseFamilies('Arial, ' + name, { groups: [] }), "Arial," + group, name);
    assert.equal(S.chineseFamilies('SimSun, ' + name, { groups: [] }), 'SimSun, ' + name, name);
    assert.equal(S.prepend('var(--song), ' + name, { groups: [] }, false), 'var(--song), ' + name, name);
    assert.equal(S.chineseFamilies(name, { groups: [] }, false), group, name);
  }
  assert.ok(!S.DEFAULT_TARGETS.includes("Apple UI System"));
  assert.equal(S.chineseFamilies('ui-serif, ui-monospace, monospace', { groups: [] }), "ui-serif, ui-monospace, monospace, " + group);
});
test("变量引用支持中文、CSS 转义、嵌套回退、注释及大小写敏感名称", () => {
  assert.deepEqual([...S.variableReferences('var(--字体, var(--Font))')].sort(), ["--Font", "--字体"].sort());
  assert.deepEqual([...S.variableReferences('v\\61 r(--\\5b57 \\4f53 )')], ["--字体"]);
  assert.deepEqual([...S.variableReferences('"var(--fake)" /* var(--other) */ var(--real)')], ["--real"]);
  const nested = Array.from({ length: 70 }, (_, i) => "var(--f" + i + ",").join("") + "Arial" + ")".repeat(70);
  assert.equal(S.firstVariableReferences(nested).size, 70);
});
test("字体列表保留引号内逗号，按输入顺序去重并生成独立本机字体引用", () => {
  assert.deepEqual([...S.fontNames('Arial， "A,B", Arial, "Times New Roman"\nCourier New')], ["Arial", "A,B", "Times New Roman", "Courier New"]);
  assert.deepEqual([...S.fontNames(String.raw`"A\22 B", "A\2c B"`)], ['A"B', "A,B"]);
  assert.deepEqual([...S.fontNames(String.raw`Courier\20 New, A\,B`)], ["Courier New", "A,B"]);
  assert.deepEqual([...S.chineseFontFamilies('PingFang UI SC, Custom Font, PingFang SC')], ["PingFang UI SC", "Custom Font", "PingFang SC"]);
  assert.equal(S.chineseFamilies('"Microsoft YaHei", Arial', { groups: [], cjkFont: '"A,B", Custom Font' }), '"SF Pro Text", "Local Replacement Font 1", "A,B", "Local Replacement Font 2", "Custom Font", "Local Replacement Font 3", Arial');
  assert.deepEqual([...S.fontFaces({ font: 'Missing Font, "A,B", Courier New', cjkMode: "off" })].map(face => face.source), ["Missing Font", "A,B", "Courier New"]);
  assert.deepEqual([...S.punctuationFaces({ font: 'Arial, PingFang UI SC' })].map(x => [x.family, x.weight]), [["Shared Punctuation Font", "normal"], ["Shared Punctuation Font 2", "100 900"]]);
  const many = [...Array.from({ length: 32 }, (_, i) => "Missing " + i), "Arial"];
  assert.deepEqual([...S.fontNames(many.join(","))], many);
  assert.equal(S.fontNames("A".repeat(301))[0].length, 301);
  const modified = S.prepend('Arial, sans-serif', { cjkMode: "off", font: 'Courier New, Arial' });
  assert.equal(modified, '"Shared Punctuation Font", "Shared Punctuation Font 2", Arial, sans-serif');
  assert.equal(S.prepend(modified, { cjkMode: "off", font: 'Courier New, Arial' }), modified);
});
test("宋体与楷体独立选择替换，默认关闭，关闭黑体时仍处理变量回退", () => {
  assert.equal(S.normalize({}).replaceSong, false);
  assert.equal(S.normalize({}).replaceKai, false);
  const settings = { cjkMode: "off", replaceSong: true, songFont: "Song Custom, SimSun", replaceKai: true, kaiFont: "Kai Custom, KaiTi" };
  assert.equal(S.hasFonts({ ...settings, groups: [] }), true);
  assert.equal(S.chineseFamilies('Arial, SimSun, KaiTi, FangSong, serif', settings), 'Arial,"Song Custom", "Local Replacement Font 1", "SimSun", "Local Replacement Font 2","Kai Custom", "Local Replacement Font 3", "KaiTi", "Local Replacement Font 4", FangSong, serif');
  assert.equal(S.chineseFamilies('var(--song, var(--missing, "宋体")), serif', settings), 'var(--song, var(--missing,"Song Custom", "Local Replacement Font 1", "SimSun", "Local Replacement Font 2")), serif');
  assert.equal(S.chineseFamilies('"思源宋体", "楷体", "Songti TC", "Kaiti TC"', { ...settings, replaceKai: false }), '"思源宋体", "楷体", "Songti TC", "Kaiti TC"');
  assert.equal(S.chineseFamilies('generic(kai), serif', settings), '"Kai Custom", "Local Replacement Font 3", "KaiTi", "Local Replacement Font 4", serif');
  assert.equal(S.chineseFamilies('"SF Pro Text", SimSun', settings), '"SF Pro Text","Song Custom", "Local Replacement Font 1", "SimSun", "Local Replacement Font 2"');
  assert.equal(S.chineseFamilies('KaiTi', { ...settings, kaiFont: '"SF Pro Text", Kai Custom' }), '"SF Pro Text", "Local Replacement Font 3", "Kai Custom", "Local Replacement Font 4"');
  assert.equal(S.chineseFamilies('Arial, serif', settings), 'Arial, serif');
  assert.equal(S.hasFonts({ groups: [], cjkMode: "off", replaceSong: false, replaceKai: false }), false);
});
test("宋体开关只匹配宋体与 SimSun，其他宋体名称保留原列表及变量回退", () => {
  for (const cjkMode of ["off", "replace"]) {
    const settings = { cjkMode, replaceSong: true, songFont: "Song Custom" };
    for (const family of ['"宋体"', "SimSun", "simsun", String.raw`"\5b8b \4f53 "`]) {
      const local = cjkMode === "off" ? 1 : 3;
      assert.equal(S.chineseFamilies(`Arial, ${family}, serif`, settings), `Arial,"Song Custom", "Local Replacement Font ${local}", serif`);
    }
    for (const family of ["NSimSun", "STSong", "Songti SC", "新宋体", "华文宋体", "宋体-简", "Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", "思源宋体", "Songti TC"]) {
      const value = `Arial, "${family}", sans-serif`;
      assert.equal(S.chineseFamilies(value, settings), value, family);
      const fallback = `var(--font, var(--backup, "${family}")), serif`;
      assert.equal(S.chineseFamilies(fallback, settings), fallback, family);
    }
  }
});
test("站点关闭中文替换时同步停用宋体与楷体，独立标点字体列表仍生效", () => {
  const configured = { replaceSong: true, replaceKai: true, siteRules: [{ domain: "example.com", cjkMode: "off", font: "Courier New, Arial" }] };
  const effective = S.effective(configured, "https://example.com");
  assert.equal(effective.replaceSong, false);
  assert.equal(effective.replaceKai, false);
  assert.equal(effective.font, "Courier New, Arial");
  assert.equal(S.effective(configured, "https://other.example").replaceSong, true);
});

test("serif 原位组合保留前置字体和显式字体名称，嵌套回退及重复处理保持一致", () => {
  const settings = { replaceSerif: true, serifChinese: "Missing Chinese, SimSun", serifWestern: "Missing Western, Times New Roman" };
  const western = '"Missing Western", "Mixed Serif Western", "Times New Roman", "Mixed Serif Western 2"';
  const group = '"Mixed Serif Punctuation", "Mixed Serif Punctuation 2", ' + western + ', "Missing Chinese", "Mixed Serif Chinese", "SimSun", "Mixed Serif Chinese 2", serif';
  assert.equal(S.normalize({}).replaceSerif, false);
  assert.equal(S.normalize({}).serifShared, "western");
  assert.equal(S.normalize({ serifShared: "chinese" }).serifShared, "chinese");
  assert.equal(S.prepend("Arial, serif", settings), S.prefix + "Arial," + group);
  assert.equal(S.prepend("serif", settings), group);
  assert.equal(S.prepend("SimSun", settings), group.replace(/serif$/, "SimSun"));
  assert.equal(S.prepend('"宋体"', settings), group.replace(/serif$/, '"宋体"'));
  for (const value of ['"Times New Roman"', 'Times New Roman', '"TIMES NEW ROMAN"', String.raw`"Times New \52 oman"`]) {
    assert.equal(S.hasSerif(value), true, value);
    assert.equal(S.prepend(value, settings), western + ", " + value, value);
    assert.equal(S.prepend(value, { ...settings, serifShared: "chinese" }), '"Mixed Serif Punctuation", "Mixed Serif Punctuation 2", ' + western + ", " + value, value);
  }
  assert.equal(S.normalize({ replaceSong: true, replaceSerif: true }).replaceSong, false);
  assert.equal(S.prepend(S.prepend("Arial, serif", settings), settings), S.prefix + "Arial," + group);
  assert.equal(S.prepend(String.raw`s\65 rif`, settings).includes('"Mixed Serif Chinese"'), true);
  for (const value of ['"serif"', "ui-serif", "sans-serif", "monospace", '"Songti SC"', '"新宋体"', '"思源宋体"']) {
    assert.equal(S.hasSerif(value), false, value);
    assert.equal(S.prepend(value, settings).includes("Mixed Serif"), false, value);
  }
  const nested = S.prepend("var(--a, var(--b, serif))", settings);
  assert.ok(nested.includes('var(--b,' + group + ")"));
  assert.ok(!nested.includes("Shared Punctuation Font"));
  assert.equal(S.hasSerif('var(--a, "serif")'), false);
  assert.equal(S.prepend("var(--a)", settings, false), "var(--a)");
  assert.equal(S.hasFonts({ groups: [], cjkMode: "off", replaceSerif: true }), true);
  assert.equal(S.effective({ ...settings, siteRules: [{ domain: "example.com", cjkMode: "off" }] }, "https://example.com").replaceSerif, false);
});

test("标点按原字体名称标签筛选，变量名称与替换后的字体不参与判断", () => {
  const options = { cjkMode: "off" };
  for (const value of ['Arial, sans-serif', '"Faux SANS", Arial', '"WenQuanYi Micro Hei"', 'SimHei', '"Heiti SC"', '"黑体"', String.raw`"Noto \53 ans SC"`]) {
    assert.equal(S.hasSans(value), true, value);
    assert.equal(S.prepend(value, options), S.prefix + value, value);
  }
  for (const value of ['"Space Grotesk", Arial, sans-serif', '"Times New Roman", sans-serif', 'Georgia, "Noto Sans SC"', 'serif', 'SimSun', 'KaiTi', 'var(--sans-font)', 'var(--hei, serif)', 'Custom /* sans-serif */']) {
    assert.equal(S.hasSans(value), false, value);
    assert.equal(S.prepend(value, options), value, value);
  }
  assert.equal(S.prepend('Custom', { cjkFont: 'Fake Sans' }), '"Shared Punctuation Font", Custom, "SF Pro Text", "Local Replacement Font 1", "Fake Sans", "Local Replacement Font 2"');
  assert.equal(S.prepend('Custom', { cjkMode: "off", cjkFont: 'Fake Sans' }), 'Custom');
  assert.equal(S.prepend('var(--a, var(--b, Arial, sans-serif))', options), 'var(--a,var(--b,"Shared Punctuation Font", Arial, sans-serif))');
  assert.equal(S.prepend('"Noto Sans SC", serif', { ...options, replaceSerif: true }).startsWith(S.prefix), true);
  assert.equal(S.hasSans('Arial', { punctuationTargets: [] }), false);
  assert.ok(!S.prepend('"Times New Roman", sans-serif', { ...options, replaceSerif: true }).includes('Shared Punctuation Font'));
});

test("正文带入共用标点时绝对前置并去重，衬线与等宽代码字体保持原顺序", () => {
  const deepseek = 'quote-cjk-patch, Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const lifted = S.prepend(deepseek, {});
  assert.ok(lifted.startsWith('"Shared Punctuation Font", quote-cjk-patch, Inter,'));
  assert.equal(lifted.split("Shared Punctuation Font").length - 1, 1);
  assert.equal(S.prepend(lifted, {}), lifted);
  assert.equal(S.prepend(deepseek, { cjkMode: "off" }), deepseek);
  const multi = S.prepend('quote-cjk-patch, Inter, system-ui', { font: "Courier New, Arial" });
  assert.ok(multi.startsWith('"Shared Punctuation Font", "Shared Punctuation Font 2", quote-cjk-patch, Inter,'));
  assert.equal(multi.split("Shared Punctuation Font").length - 1, 2);
  assert.equal(S.prepend(multi, { font: "Courier New, Arial" }), multi);
  assert.ok(S.prepend('var(--a, quote-cjk-patch, Inter, system-ui)', {}).startsWith('var(--a,"Shared Punctuation Font", quote-cjk-patch, Inter,'));
  for (const code of [
    'Consolas, Monaco, "Andale Mono", "Ubuntu Mono", monospace',
    'Menlo, Monaco, Consolas, "Cascadia Mono", "DejaVu Sans Mono", "JetBrains Mono", "Fira Code", Courier, monospace',
    '"DejaVu Sans Mono", monospace',
    '"Noto Sans Mono", sans-serif',
    '"Source Code Pro", ui-monospace',
    'SFMono-Regular, Menlo, monospace'
  ]) {
    assert.equal(S.hasMonospace(code), true, code);
    assert.equal(S.hasSans(code), false, code);
    const out = S.prepend(code, {});
    assert.ok(!out.startsWith(S.prefix), code);
    assert.ok(out.includes('"Shared Punctuation Font"'), code);
  }
  for (const nonMono of ['"Arial Unicode MS"', '"Encode Sans"', 'Montserrat', 'quote-cjk-patch, Inter']) {
    assert.equal(S.hasMonospace(nonMono), false, nonMono);
  }
  for (const serif of [
    'Georgia, sans-serif',
    '"Times New Roman", sans-serif',
    '"Adobe Caslon Pro", system-ui',
    '"Source Serif 4", sans-serif',
    'ui-serif, sans-serif'
  ]) {
    assert.equal(S.hasSerifFamily(serif), true, serif);
    const out = S.prepend(serif, {});
    assert.ok(!out.startsWith(S.prefix), serif);
    assert.ok(out.includes('"Shared Punctuation Font"'), serif);
  }
  assert.equal(S.prepend('var(--a, Consolas, monospace)', {}, false), 'var(--a, Consolas, monospace)');
  assert.ok(S.prepend('var(--a, Consolas, monospace)', {}).startsWith('var(--a, Consolas, monospace), "Shared Punctuation Font",'));
});

test("splitFontShorthand 拆分整段变量简写与带字号行高的 font 简写", () => {
  const plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(S.splitFontShorthand("var(--dsw-font-markdown-base)")), { kind: "var", variable: { name: "--dsw-font-markdown-base", fallback: null } });
  assert.deepEqual(plain(S.splitFontShorthand("var(--card-font, 500 12px/17px var(--dsw-font-family))")), {
    kind: "var", variable: { name: "--card-font", fallback: " 500 12px/17px var(--dsw-font-family)" }
  });
  for (const [input, prefix, family] of [
    ["16px/28px var(--dsw-font-family)", "16px/28px ", "var(--dsw-font-family)"],
    ["700 24px/34px var(--dsw-font-family)", "700 24px/34px ", "var(--dsw-font-family)"],
    ["italic 600 16px/28px var(--dsw-font-family)", "italic 600 16px/28px ", "var(--dsw-font-family)"],
    ["oblique 12deg bold clamp(14px, 1vw, 18px) / 1.5 var(--f), Arial", "oblique 12deg bold clamp(14px, 1vw, 18px) / 1.5 ", "var(--f), Arial"],
    ["var(--weight) 16px/28px var(--dsw-font-family)", "var(--weight) 16px/28px ", "var(--dsw-font-family)"],
    ["400 var(--size)/var(--lh) var(--dsw-font-family)", "400 var(--size)/var(--lh) ", "var(--dsw-font-family)"],
    ['16px "quote-cjk-patch", Inter, sans-serif', "16px ", '"quote-cjk-patch", Inter, sans-serif']
  ]) {
    assert.deepEqual(plain(S.splitFontShorthand(input)), { kind: "family", prefix, family }, input);
  }
  for (const invalid of ["", "caption", "inherit", "16px", "Arial, sans-serif", "var(--a), Arial"]) {
    assert.equal(S.splitFontShorthand(invalid), null, invalid);
  }
});

test("衬线字体保留完整范围，中文同码标点独立提取", () => {
  const intervals = text => text.split(",").map(item => item.slice(2).split("-").map(x => parseInt(x, 16))).map(([start, end]) => [start, end ?? start]);
  const contains = (ranges, char) => ranges.some(([start, end]) => char.codePointAt(0) >= start && char.codePointAt(0) <= end);
  const punctuation = intervals(S.SERIF_SHARED_RANGE);
  for (const char of "“”…—·※§†©±") assert.ok(contains(punctuation, char), char);
  for (const char of "中文。，㐀𠀀𱍐ABC2026éΩЖ") assert.ok(!contains(punctuation, char), char);
  const faces = S.serifFaces({ replaceSerif: true, serifChinese: "PingFang UI SC, SimSun", serifWestern: "Arial" });
  assert.deepEqual([...faces].filter(x => !x.family.includes("Punctuation")).map(x => [x.side, x.weight, x.range]), [["chinese", "100 900", "U+0-10FFFF"], ["chinese", "normal", "U+0-10FFFF"], ["western", "normal", "U+0-10FFFF"]]);
  assert.ok(faces.filter(x => x.family.includes("Punctuation")).every(x => x.range === S.SERIF_SHARED_RANGE));
});

test("TNR 与宋体共存时保留原顺序，serif 变量后备补齐中西文字体", () => {
  const settings = { replaceSerif: true, serifChinese: "Chinese Custom", serifWestern: "Western Custom", groups: [], cjkMode: "off" };
  const names = value => [...S.familyList(S.prepend(value, settings))].map(S.familyName);
  const western = ["western custom", "mixed serif western"];
  const chinese = ["chinese custom", "mixed serif chinese"];
  assert.deepEqual(names('"Times New Roman", SimSun'), [...western, "times new roman", "mixed serif punctuation", ...chinese, "simsun"]);
  assert.deepEqual(names('SimSun, "Times New Roman"'), ["mixed serif punctuation", ...western, ...chinese, "simsun", "times new roman"]);
  for (const value of ['"Times New Roman", SimSun', 'SimSun, "Times New Roman"']) assert.equal(S.prepend(S.prepend(value, settings), settings), S.prepend(value, settings));
  const fallback = S.prepend("var(--font, var(--backup, serif))", settings);
  assert.ok(fallback.includes('var(--backup,"Mixed Serif Punctuation", "Western Custom", "Mixed Serif Western", "Chinese Custom", "Mixed Serif Chinese", serif)'));
});

test("字重映射默认留空，同一家族按大小写无关名称组合且只前置一次", () => {
  assert.deepEqual([...S.normalize({}).fontMappings], []);
  const fontMappings = [
    { family: "Reading", font: 'Missing Font, "A,B"', weight: "100～399" },
    { family: "READING", font: "Reading Heavy", weight: "400—900" }
  ];
  const settings = { cjkMode: "off", font: "reading, Arial", fontMappings };
  assert.deepEqual([...S.normalize(settings).fontMappings].map(row => row.weight), ["100 399", "400 900"]);
  const punctuation = S.punctuationFaces(settings);
  assert.deepEqual([...punctuation].map(face => [face.family, face.weight]), [
    ["Shared Punctuation Font", "100 399"], ["Shared Punctuation Font", "400 900"], ["Shared Punctuation Font 2", "normal"]
  ]);
  assert.ok(punctuation[0].sources.includes('local("A,B")'));
  assert.ok(!punctuation[0].sources.includes('local("A")'));
  assert.equal(S.prepend("Arial, sans-serif", settings), '"Shared Punctuation Font", "Shared Punctuation Font 2", Arial, sans-serif');
  const serif = S.serifFaces({ ...settings, replaceSerif: true, serifChinese: "READING", serifWestern: "Arial" });
  assert.deepEqual([...serif].map(face => [face.family, face.weight]), [
    ["Mixed Serif Chinese", "100 399"], ["Mixed Serif Chinese", "400 900"], ["Mixed Serif Western", "normal"],
    ["Mixed Serif Punctuation", "100 399"], ["Mixed Serif Punctuation", "400 900"]
  ]);
  assert.equal(serif[0].range, "U+0-10FFFF");
});

test("正文映射和精确字面使用本机引用，普通家族保留原生粗细选择与后备", () => {
  const settings = { groups: [], cjkWesternFont: "", cjkFont: "Reading", fontMappings: [
    { family: "Reading", font: "Reading Light", weight: "100 399" },
    { family: "Reading", font: "Reading Heavy", weight: "400 900" }
  ] };
  assert.equal(S.chineseFamilies("Microsoft YaHei", settings), '"Local Replacement Font 1"');
  assert.deepEqual([...S.fontFaces(settings)].filter(face => face.body).map(face => [face.weight, face.source]), [["100 399", "Reading Light"], ["400 900", "Reading Heavy"]]);
  const fontAliases = {
    "example bold": { family: "Example Family", fullName: "Example Bold", postscriptName: "Example-Bold", exact: true },
    "example family": { family: "Native Family", fullName: "Example Regular", postscriptName: "Example-Regular", exact: false }
  };
  const exact = { groups: [], cjkWesternFont: "", cjkFont: "Example Bold", fontAliases };
  assert.equal(S.chineseFamilies("Microsoft YaHei", exact), '"Local Replacement Font 1"');
  const [face] = S.fontFaces(exact);
  assert.ok(face.sources.includes('local("Example Bold")'));
  assert.ok(face.sources.includes('local("Example-Bold")'));
  assert.equal(S.chineseFamilies("Microsoft YaHei", { ...exact, cjkFont: "Example Family" }), '"Native Family", "Local Replacement Font 1"');
  assert.equal(S.chineseFamilies("Microsoft YaHei", { groups: [], cjkWesternFont: "", cjkFont: "Unindexed Full Name" }), '"Unindexed Full Name", "Local Replacement Font 1"');
  assert.equal(S.chineseFamilies("Microsoft YaHei", { ...exact, cjkFont: "旧完整字面", fontAliases: {
    "旧完整字面": { family: "Native Family", fullName: "Incomplete Mac Name", postscriptName: "Example-Bold" }
  } }), '"旧完整字面", "Local Replacement Font 1", "Native Family"');
});

test("字重接受常用区间写法并统一存储与显示格式，边界使用 CSS 的 1～1000", () => {
  for (const [value, expected] of [["1", [1, 1]], ["1000", [1000, 1000]], [" 400 ", [400, 400]], ["400.5 700.25", [400.5, 700.25]]]) {
    assert.deepEqual([...S.weightRange(value)], expected, value);
  }
  for (const separator of [" ", "-", "~", "～", "〜", "—", "——", "–", "－", "−"]) {
    const value = ` 100${separator}200 `;
    assert.deepEqual([...S.weightRange(value)], [100, 200], value);
  }
  assert.equal(S.normalizeWeight(" 000100~0200.0 "), "100 200");
  assert.equal(S.normalizeWeight("000100~0200.0", "～"), "100～200");
  assert.equal(S.normalizeWeight("400~400", "～"), "400");
  for (const value of ["", "0", "1001", "900~100", "-100~200", "100--200", "100 200 300", "100~200~300", "normal", "NaN", "1e2", 400]) {
    assert.equal(S.weightRange(value), null, String(value));
    assert.equal(S.normalizeWeight(typeof value === "string" ? ` ${value} ` : value), typeof value === "string" ? value : "");
  }
});
