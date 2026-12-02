(() => {
  "use strict";
  const FAMILY = "Shared Punctuation Font";
  const SERIF_CHINESE = "Mixed Serif Chinese";
  const SERIF_WESTERN = "Mixed Serif Western";
  const SERIF_PUNCTUATION = "Mixed Serif Punctuation";
  const CHINESE_FONTS = Object.freeze([
    "Microsoft YaHei", "Microsoft YaHei UI", "微软雅黑",
    "PingFang SC", "PingFang UI SC", "苹方-简",
    "Hiragino Sans GB",
    "Noto Sans SC", "Noto Sans CJK SC", "Source Han Sans SC", "思源黑体",
    "WenQuanYi Micro Hei",
    "HarmonyOS Sans SC", "HarmonyOS_Sans_SC"
  ]);
  const SYSTEM_FONTS = Object.freeze([
    "-apple-system", "-apple-system-font", "-webkit-system-font", "BlinkMacSystemFont",
    "system-ui", "ui-sans-serif", "sans-serif",
    "-apple-system-headline", "-apple-system-body", "-apple-system-subheadline",
    "-apple-system-footnote", "-apple-system-caption1", "-apple-system-caption2",
    "-apple-system-short-headline", "-apple-system-short-body", "-apple-system-short-subheadline",
    "-apple-system-short-footnote", "-apple-system-short-caption1", "-apple-system-tall-body",
    "-apple-system-title0", "-apple-system-title1", "-apple-system-title2",
    "-apple-system-title3", "-apple-system-title4"
  ]);
  const DEFAULT_TARGETS = Object.freeze([...CHINESE_FONTS, ...SYSTEM_FONTS]);
  const PUNCTUATION_TARGETS = Object.freeze([...DEFAULT_TARGETS,
    "Arial", "Arial Unicode MS", "Helvetica", "Helvetica Neue", "Verdana", "Tahoma",
    "Segoe UI", "Segoe UI Variable", "Trebuchet MS", "Calibri", "Liberation Sans", "DejaVu Sans",
    "Roboto", "Open Sans", "Noto Sans", "SF Pro Text", "SF Pro Display"]);
  const systemNames = new Set(SYSTEM_FONTS.map(x => x.toLowerCase()));
  // 已保存的旧默认名单按完整集合识别，保留用户编辑过的名单。
  const LEGACY_CHINESE_FONTS = [
    "Microsoft YaHei", "Microsoft YaHei UI", "微软雅黑", "微软雅黑 UI",
    "Microsoft JhengHei", "Microsoft JhengHei UI", "微軟正黑體", "微軟正黑體 UI",
    "HarmonyOS Sans SC", "HarmonyOS_Sans_SC",
    "MiSans", "MiSans VF", "OPPO Sans", "OPPOSans",
    "PingFang SC", "PingFang TC", "PingFang HK", "PingFang UI SC", "苹方", "苹方-简", "苹方-繁", "苹方-港",
    "Hiragino Sans GB", "冬青黑体简体中文",
    "Noto Sans SC", "Noto Sans TC", "Noto Sans HK", "Noto Sans CJK SC", "Noto Sans CJK TC", "Noto Sans CJK HK",
    "Source Han Sans SC", "Source Han Sans CN", "Source Han Sans TC", "Source Han Sans TW", "Source Han Sans HK", "Source Han Sans HC",
    "SourceHanSansSC", "SourceHanSansCN", "SourceHanSansTC", "SourceHanSansTW", "SourceHanSansHK", "SourceHanSansHC",
    "思源黑体", "思源黑体 CN", "思源黑体 SC", "思源黑體", "思源黑體 TC", "思源黑體 HK"
  ];
  const LEGACY_TARGET_SETS = [
    new Set(CHINESE_FONTS.map(x => x.toLowerCase())),
    new Set(LEGACY_CHINESE_FONTS.map(x => x.toLowerCase())),
    new Set([...LEGACY_CHINESE_FONTS, "HarmonyOS Sans", "HarmonyOS Sans TC", "HarmonyOS Sans HK", "HarmonyOS_Sans", "HarmonyOS_Sans_TC"].map(x => x.toLowerCase()))
  ];
  const CHINESE_NON_SANS = new Set([
    "SimSun", "NSimSun", "STSong", "Songti SC", "Songti TC",
    "KaiTi", "KaiTi_GB2312", "STKaiti", "Kaiti SC", "Kaiti TC", "DFKai-SB", "BiauKai",
    "FangSong", "FangSong_GB2312", "STFangsong"
  ].map(x => x.toLowerCase()));
  // 只匹配 Windows 宋体及其英文名称，其他宋体沿用网站声明。
  const SONG_FONTS = new Set(["SimSun", "宋体"].map(x => x.toLowerCase()));
  const KAI_FONTS = new Set([
    "KaiTi", "KaiTi_GB2312", "STKaiti", "Kaiti SC", "楷体", "楷体_GB2312", "华文楷体", "楷体-简"
  ].map(x => x.toLowerCase()));
  // 等宽代码字体名单与名称模式；命中后保持正文标点在后备位置，不前置到等宽字体前。
  const MONOSPACE_FONTS = new Set([
    "monospace", "ui-monospace",
    "consolas", "menlo", "monaco", "courier", "courier new",
    "cousine", "inconsolata", "hack", "iosevka", "lucida console",
    "fixedsys", "terminal", "andale mono", "fira code", "cascadia code",
    "source code pro", "jetbrains mono", "victor mono", "berkeley mono",
    "operator mono", "dank mono", "sfmono-regular"
  ]);
  const MONOSPACE_PATTERN = /(?:^|[\s_-])(?:mono|monospace|monospaced|sfmono|monaspace|code|console|typewriter|fixedsys|terminal)(?:$|[\s_-])|等宽/i;
  // 常见西文与通用衬线名称；遵循衬线跳过规则，不将正文组标点提升到衬线字体前。
  const WESTERN_SERIF_FONTS = new Set([
    "serif", "ui-serif",
    "times", "times new roman", "georgia", "cambria", "cambria math",
    "garamond", "eb garamond", "palatino", "palatino linotype", "book antiqua",
    "baskerville", "libre baskerville", "didot", "bodoni", "bodoni 72", "bodoni mt",
    "charter", "constantia", "hoefler text", "century", "century schoolbook",
    "caslon", "adobe caslon pro", "big caslon", "minion", "minion pro",
    "merriweather", "playfair display", "lora", "spectral", "newsreader",
    "crimson text", "crimson pro", "vollkorn", "bitter", "bookman", "bookman old style",
    "rockwell", "perpetua", "calisto mt", "goudy old style", "sylfaen", "stix", "stix two text",
    "new york"
  ]);
  const CHANNEL = "shared-punctuation-font/v1";
  const GROUPS = Object.freeze([
    { id: "quotes", label: "弯引号", chars: "‘’‚‛“”„‟", enabled: true },
    { id: "ellipsis", label: "省略号", chars: "…‥", enabled: true },
    { id: "dashes", label: "破折号与连接号", chars: "‐‑‒–—―", enabled: true },
    { id: "dots", label: "间隔号与项目符号", chars: "·•‣⁃", enabled: true },
    { id: "references", label: "参考与章节符号", chars: "※§¶†‡", enabled: true },
    { id: "guillemets", label: "角形引号", chars: "«»‹›", enabled: false },
    { id: "ascii", label: "英文标点", chars: "\"'!#$%&()*+,-./:;<=>?@[\\]^_`{|}~", enabled: false },
    { id: "symbols", label: "常用符号", chars: "©®™°±×÷‰‱", enabled: false }
  ]);
  const WORK = Symbol("字体工作配置");
  const working = value => value?.[WORK] ? value : normalize(value);
  function normalize(value = {}) {
    if (!value || typeof value !== "object" || Array.isArray(value)) value = {};
    const selected = Array.isArray(value.groups) ? value.groups : GROUPS.filter(x => x.enabled).map(x => x.id);
    let targets = Array.isArray(value.cjkTargets) ? [...new Set(value.cjkTargets.filter(x => typeof x === "string" && x.trim()).map(x => x.trim()))] : [...DEFAULT_TARGETS];
    if (LEGACY_TARGET_SETS.some(x => x.size === targets.length)) {
      const names = new Set(targets.map(x => x.toLowerCase()));
      if (LEGACY_TARGET_SETS.some(x => x.size === names.size && [...names].every(name => x.has(name)))) targets = [...DEFAULT_TARGETS];
    }
    const result = {
      enabled: value.enabled !== false,
      font: typeof value.font === "string" && value.font.trim() ? value.font.trim() : "PingFang UI SC",
      groups: GROUPS.filter(x => selected.includes(x.id)).map(x => x.id),
      extra: typeof value.extra === "string" ? value.extra : "",
      punctuationTargets: Array.isArray(value.punctuationTargets) ? [...new Set(value.punctuationTargets.filter(x => typeof x === "string" && x.trim()).map(x => x.trim()))] : [...PUNCTUATION_TARGETS],
      fontAliases: normalizeFontAliases(value.fontAliases),
      fontMappings: Array.isArray(value.fontMappings) ? value.fontMappings.filter(row => row && typeof row === "object").map(row => ({
        family: typeof row.family === "string" ? row.family.trim() : "",
        font: typeof row.font === "string" ? row.font.trim() : "",
        weight: normalizeWeight(row.weight)
      })) : [],
      cjkMode: value.cjkMode === "off" ? "off" : "replace",
      cjkFont: typeof value.cjkFont === "string" && value.cjkFont.trim() ? value.cjkFont.trim() : "PingFang UI SC",
      cjkWesternFont: typeof value.cjkWesternFont === "string" ? value.cjkWesternFont.trim() : "SF Pro Text",
      cjkTargets: targets,
      replaceSong: value.replaceSong === true && value.replaceSerif !== true,
      songFont: typeof value.songFont === "string" && value.songFont.trim() ? value.songFont.trim() : "Songti SC",
      replaceKai: value.replaceKai === true,
      kaiFont: typeof value.kaiFont === "string" && value.kaiFont.trim() ? value.kaiFont.trim() : "Kaiti SC",
      replaceSerif: value.replaceSerif === true,
      serifChinese: typeof value.serifChinese === "string" && value.serifChinese.trim() ? value.serifChinese.trim() : "Songti SC, SimSun",
      serifWestern: typeof value.serifWestern === "string" && value.serifWestern.trim() ? value.serifWestern.trim() : "Times New Roman",
      serifShared: value.serifShared === "chinese" ? "chinese" : "western",
      siteRules: Array.isArray(value.siteRules) ? value.siteRules.filter(x => x && typeof x === "object").map(x => ({
        domain: typeof x.domain === "string" ? x.domain.trim() : "",
        action: ["on", "off"].includes(x.action) ? x.action : "inherit",
        font: typeof x.font === "string" ? x.font.trim() : "",
        cjkMode: ["off", "replace"].includes(x.cjkMode) ? x.cjkMode : "inherit"
      })) : []
    };
    // 工作数据不进入存储或消息；同一配置的声明处理直接复用名称集合与字体范围。
    Object.defineProperty(result, WORK, { value: {
      targets: new Set(result.cjkTargets.map(name => name.toLowerCase())),
      punctuationTargets: new Set(result.punctuationTargets.map(name => name.toLowerCase()))
    } });
    return result;
  }
  function parseDomain(value) {
    try {
      const text = value.trim().replace(/^\*\./, "");
      const authority = text.replace(/^https?:\/\//i, "").split(/[/?#]/)[0];
      if (!text || /\s/.test(text) || authority.includes("*") || /:(?:\D|$)/.test(authority.replace(/\[[^\]]+\]/, "ipv6"))) return null;
      const url = new URL(/^[\w-]+:\/\//.test(text) ? text : "https://" + text);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
      const port = authority.match(/:(\d+)$/);
      return { host: url.hostname.replace(/\.$/, ""), port: port ? String(Number(port[1])) : "" };
    } catch { return null; }
  }
  function matchRule(settings, location) {
    let url;
    try { url = new URL(location); } catch { return null; }
    const host = url.hostname.replace(/\.$/, "");
    const port = url.port || (url.protocol === "https:" ? "443" : "80");
    let best = null;
    let score = -1;
    for (const rule of settings.siteRules) {
      const domain = parseDomain(rule.domain);
      if (!domain || !(host === domain.host || host.endsWith("." + domain.host)) || (domain.port && domain.port !== port)) continue;
      const rank = domain.host.length * 2 + Number(Boolean(domain.port));
      if (rank > score) { best = rule; score = rank; }
    }
    return best;
  }
  function effective(value, location) {
    const settings = normalize(value), best = matchRule(settings, location);
    return Object.assign(settings, { enabled: best?.action === "off" ? false : best?.action === "on" ? true : settings.enabled, font: best?.font || settings.font, cjkMode: best && best.cjkMode !== "inherit" ? best.cjkMode : settings.cjkMode,
      replaceSong: best?.cjkMode === "off" ? false : settings.replaceSong,
      replaceKai: best?.cjkMode === "off" ? false : settings.replaceKai,
      replaceSerif: best?.cjkMode === "off" ? false : settings.replaceSerif });
  }
  function characters(value) {
    const settings = working(value);
    return settings[WORK].characters ||= [...new Set([...GROUPS.filter(x => settings.groups.includes(x.id)).map(x => x.chars).join(""), ...settings.extra])]
      .filter(x => !/\s/u.test(x) && !(x.codePointAt(0) >= 0xD800 && x.codePointAt(0) <= 0xDFFF))
      .sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  }
  function unicodeRange(value) {
    const settings = working(value);
    if (settings[WORK].range !== undefined) return settings[WORK].range;
    const numbers = characters(settings).map(x => x.codePointAt(0));
    const ranges = [];
    const code = n => n.toString(16).toUpperCase().padStart(4, "0");
    for (let i = 0; i < numbers.length; i++) {
      const start = numbers[i];
      let end = start;
      while (numbers[i + 1] === end + 1) end = numbers[++i];
      ranges.push("U+" + code(start) + (end !== start ? "-" + code(end) : ""));
    }
    return settings[WORK].range = ranges.join(",");
  }
  function cssString(value) {
    return '"' + value.replace(/["\\\n\r\f\0]/g, x => "\\" + x.codePointAt(0).toString(16) + " ") + '"';
  }
  function normalizeFontAliases(value, limit = 4096) {
    const entries = value && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : [];
    return Object.fromEntries(entries.slice(0, limit).filter(([name, entry]) => name.length <= 300 && entry && typeof entry.family === "string" && entry.family.length <= 300 && typeof entry.fullName === "string" && entry.fullName.length <= 300).map(([name, entry]) => [name.toLowerCase(), {
      family: entry.family, fullName: entry.fullName,
      postscriptName: typeof entry.postscriptName === "string" ? entry.postscriptName.slice(0, 300) : "",
      weight: weightRange(entry.weight) ? normalizeWeight(entry.weight) : "normal",
      exact: typeof entry.exact === "boolean" ? entry.exact : null
    }]));
  }
  function fontAlias(font, options) { return options?.fontAliases?.[font.toLowerCase()]; }
  function localFontSources(font, options) {
    const alias = fontAlias(font, options);
    return [...new Set([font, alias?.postscriptName, alias?.fullName, font + " Regular"].filter(Boolean))].map(name => `local(${cssString(name)})`).join(", ");
  }
  function weightRange(value) {
    const match = typeof value === "string" && value.trim().match(/^(\d+(?:\.\d+)?)(?:(?:\s*(?:[-~～〜–－−]|—{1,2})\s*|\s+)(\d+(?:\.\d+)?))?$/);
    if (!match) return null;
    const start = Number(match[1]), end = Number(match[2] ?? match[1]);
    return start >= 1 && end <= 1000 && start <= end ? [start, end] : null;
  }
  function normalizeWeight(value, separator = " ") {
    const range = weightRange(value);
    if (!range) return typeof value === "string" ? value.trim() : "";
    return range[0] === range[1] ? String(range[0]) : range.join(separator);
  }
  function mappedFaces(family, source, range, settings) {
    const rows = settings.fontMappings.filter(row => row.family.toLowerCase() === source.toLowerCase() && fontNames(row.font).length && weightRange(row.weight));
    if (rows.length) return rows.map(row => ({ family, source: row.font, range, weight: row.weight,
      sources: fontNames(row.font).map(name => localFontSources(name, settings)).join(", ") }));
    return [{ family, source, range, weight: fontAlias(source, settings)?.weight || (/^PingFang UI (?:SC|TC|HK|MO)$/i.test(source) ? "100 900" : "normal"),
      sources: localFontSources(source, settings) }];
  }
  function bodyFontReferences(value) {
    const settings = working(value);
    if (!settings[WORK].bodyReferences) {
      const lists = [...(settings.cjkMode !== "off" ? [settings.cjkWesternFont, settings.cjkFont] : []),
        ...(settings.replaceSong ? [settings.songFont] : []), ...(settings.replaceKai ? [settings.kaiFont] : [])];
      const names = [...new Set(lists.flatMap(fontNames).map(name => name.toLowerCase()))];
      settings[WORK].bodyReferences = new Map(names.map((name, i) => [name, "Local Replacement Font " + (i + 1)]));
    }
    return settings[WORK].bodyReferences;
  }
  function bodyFamilies(font, settings) {
    const local = bodyFontReferences(settings).get(font.toLowerCase());
    return replacementFamilies(font, local, settings);
  }
  function replacementFamilies(font, local, settings) {
    const mapped = settings.fontMappings.some(row => row.family.toLowerCase() === font.toLowerCase() && fontNames(row.font).length && weightRange(row.weight));
    const alias = fontAlias(font, settings);
    if (local && (mapped || alias?.exact)) return [local];
    // 旧索引没有字面分类，先保留原名并用 local() 加载，再尝试规范家族名。
    if (alias?.exact === null) return [...new Set([font, local, alias.family].filter(Boolean))];
    // 普通家族继续原生匹配粗细；完整字面名称通过后备的 local() 注册加载。
    return [...new Set([alias?.family || font, local].filter(Boolean))];
  }
  const prefix = cssString(FAMILY) + ", ";
  function familyList(value, input = false) {
    const result = [];
    let start = 0;
    let depth = 0;
    let quote = "";
    for (let i = 0; i < value.length; i++) {
      if (value[i] === "\\") { i++; continue; }
      if (quote) { if (value[i] === quote) quote = ""; continue; }
      if (value[i] === '"' || value[i] === "'") { quote = value[i]; continue; }
      if (value.startsWith("/*", i)) { const end = value.indexOf("*/", i + 2); i = end < 0 ? value.length : end + 1; continue; }
      if (value[i] === "(") depth++;
      if (value[i] === ")") depth--;
      if ((value[i] === "," || (input && /[，\r\n]/.test(value[i]))) && !depth) { result.push(value.slice(start, i)); start = i + 1; }
    }
    result.push(value.slice(start));
    return result;
  }
  function hasBodyFonts(settings) { return settings.cjkMode !== "off" || settings.replaceSong === true || settings.replaceKai === true || settings.replaceSerif === true; }
  function hasFonts(value) { const settings = working(value); return Boolean(unicodeRange(settings)) || hasBodyFonts(settings); }
  function decodeCSS(value) {
    return value.replace(/\\(?:([\da-f]{1,6})(?:\r\n|[\t\n\f\r ])?|([^\r\n\f]))/gi, (_, hex, char) => {
      if (!hex) return char;
      const n = parseInt(hex, 16);
      return n === 0 || n > 0x10FFFF || (n >= 0xD800 && n <= 0xDFFF) ? "\uFFFD" : String.fromCodePoint(n);
    }).replace(/\\(?:\r\n|[\r\n\f])/g, "");
  }
  function familyName(value) {
    let name = value.trim();
    if ((name[0] === '"' || name[0] === "'") && name.at(-1) === name[0]) name = name.slice(1, -1);
    else {
      name = name.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
      if (/[()]/.test(name)) return null;
    }
    return decodeCSS(name).replace(/[\t\r\n\f ]+/g, " ").trim().toLowerCase();
  }
  function fontNames(value) {
    const result = [], seen = new Set();
    for (const part of familyList(value, true)) {
      let name = part.trim();
      if ((name[0] === '"' || name[0] === "'") && name.at(-1) === name[0] && name.length > 1) name = decodeCSS(name.slice(1, -1));
      else if (!/['"]/.test(name.replace(/\\[\s\S]/g, ""))) name = decodeCSS(name);
      const key = name.toLowerCase();
      if (!name || seen.has(key)) continue;
      seen.add(key); result.push(name);
    }
    return result;
  }
  function punctuationFaces(value) {
    const settings = working(value), range = unicodeRange(settings);
    if (settings[WORK].punctuationFaces) return settings[WORK].punctuationFaces;
    const names = fontNames(settings.font);
    if (!range) return [];
    // 独立名称保留每个字体的字重匹配与合成粗体，列表顺序交给浏览器回退。
    return settings[WORK].punctuationFaces = names.flatMap((source, i) => mappedFaces(FAMILY + (i ? " " + (i + 1) : ""), source, range, settings));
  }
  const SERIF_SHARED_RANGE = unicodeRange({ groups: GROUPS.filter(group => group.id !== "ascii").map(group => group.id) });
  function serifFaces(value) {
    const settings = working(value);
    if (!settings.replaceSerif) return [];
    if (settings[WORK].serifFaces) return settings[WORK].serifFaces;
    return settings[WORK].serifFaces = [["chinese", SERIF_CHINESE, settings.serifChinese, "U+0-10FFFF"], ["western", SERIF_WESTERN, settings.serifWestern, "U+0-10FFFF"],
      ["chinese", SERIF_PUNCTUATION, settings.serifChinese, SERIF_SHARED_RANGE]].flatMap(([side, family, list, range]) =>
      fontNames(list).flatMap((source, i) => mappedFaces(family + (i ? " " + (i + 1) : ""), source, range, settings).map(face => ({ ...face, side }))));
  }
  function serifFamilies(settings, chinese) {
    const key = chinese ? "chinese" : "western";
    const groups = settings[WORK].serifFamilies ||= {};
    if (groups[key]) return groups[key];
    const families = (list, family) => fontNames(list).flatMap((font, i) => replacementFamilies(font, family + (i ? " " + (i + 1) : ""), settings));
    return groups[key] = [...(chinese || settings.serifShared === "chinese" ? fontNames(settings.serifChinese).map((_, i) => SERIF_PUNCTUATION + (i ? " " + (i + 1) : "")) : []),
      ...families(settings.serifWestern, SERIF_WESTERN), ...(chinese ? families(settings.serifChinese, SERIF_CHINESE) : [])].map(cssString).join(", ");
  }
  function fontFaces(value) {
    const settings = working(value);
    return [...punctuationFaces(settings), ...serifFaces(settings), ...[...bodyFontReferences(settings)].flatMap(([source, family]) =>
      mappedFaces(family, source, "U+0-10FFFF", settings).map(face => ({ ...face, body: true })))];
  }
  function isGenericSerif(value) {
    const part = value.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
    return part[0] !== '"' && part[0] !== "'" && familyName(part) === "serif";
  }
  function isSerifAlias(value) { return /^mixed serif (?:chinese|western|punctuation)(?: [2-9]\d*| 1\d+)?$/.test(familyName(value) || ""); }
  function isSerifTarget(value) { return isGenericSerif(value) || SONG_FONTS.has(familyName(value)) || familyName(value) === "times new roman"; }
  function isMonospaceName(name) {
    return name !== null && (MONOSPACE_FONTS.has(name) || MONOSPACE_PATTERN.test(name));
  }
  function isWesternSerifPart(part, name) {
    if (name === null) return false;
    if (name === "serif") return isGenericSerif(part);
    return WESTERN_SERIF_FONTS.has(name) || (!/(?:^|[\s_-])sans(?:[\s_-]|$)/i.test(name) && /(?:^|[\s_-])serif(?:$|[\s_-])|衬线/i.test(name));
  }
  function inspectFamilyParts(value, match) {
    const pending = [value];
    for (let i = 0; i < pending.length; i++) for (const part of familyList(pending[i])) {
      if (match(part)) return true;
      const opening = part.indexOf("(");
      if (opening >= 0 && decodeCSS(part.slice(0, opening).replace(/\/\*[\s\S]*?\*\//g, "").trim()).toLowerCase() === "var" && part.trimEnd().endsWith(")")) {
        const fallback = familyList(part.slice(opening + 1, part.lastIndexOf(")"))).slice(1).join(",");
        if (fallback) pending.push(fallback);
      }
    }
    return false;
  }
  function hasMonospace(value) {
    return inspectFamilyParts(value, part => isMonospaceName(familyName(part)));
  }
  function hasSerifFamily(value) {
    return inspectFamilyParts(value, part => isSerifTarget(part) || isSerifAlias(part) || isWesternSerifPart(part, familyName(part)));
  }
  // 命中衬线、中文非黑体或等宽代码字体时，不把正文带入的标点字体提升到最前面。
  function skipLeadingPunctuation(value) {
    return hasChineseNonSans(value) || hasSerifFamily(value) || hasMonospace(value);
  }
  function hasSans(value, options) {
    const name = familyName(familyList(value)[0]);
    return name !== null && !isMonospaceName(name) && (/sans|hei|黑[体體]/i.test(name) || working(options)[WORK].punctuationTargets.has(name));
  }
  function leadingVariable(value) {
    const part = familyList(value)[0];
    const opening = part.indexOf("(");
    if (opening < 0 || decodeCSS(part.slice(0, opening).replace(/\/\*[\s\S]*?\*\//g, "").trim()).toLowerCase() !== "var" || !part.trimEnd().endsWith(")")) return null;
    const args = familyList(part.slice(opening + 1, part.lastIndexOf(")")));
    const name = decodeCSS(args[0].replace(/\/\*[\s\S]*?\*\//g, "").trim());
    if (!name.startsWith("--")) return null;
    return { name, fallback: args.length > 1 ? args.slice(1).join(",") : null };
  }
  function firstVariableReferences(value) {
    const result = new Set();
    while (true) {
      const variable = leadingVariable(value);
      if (!variable) break;
      result.add(variable.name);
      if (variable.fallback === null) break;
      value = variable.fallback;
    }
    return result;
  }
  function hasSerif(value) {
    const pending = [value];
    for (let i = 0; i < pending.length; i++) for (const part of familyList(pending[i])) {
      if (isSerifTarget(part) || isSerifAlias(part)) return true;
      const opening = part.indexOf("(");
      if (opening >= 0 && decodeCSS(part.slice(0, opening).trim()).toLowerCase() === "var" && part.trimEnd().endsWith(")")) {
        const fallback = familyList(part.slice(opening + 1, part.lastIndexOf(")"))).slice(1).join(",");
        if (fallback) pending.push(fallback);
      }
    }
    return false;
  }
  function hasChineseNonSans(value) {
    const pending = [value];
    for (let i = 0; i < pending.length; i++) for (const part of familyList(pending[i])) {
      const name = familyName(part);
      if (name !== null) {
        if (CHINESE_NON_SANS.has(name) || /[宋楷]|明[体體]/.test(name) || /^(?:noto serif(?: cjk)?|source han serif) (?:sc|cn|tc|tw|hk|hc)$/.test(name)) return true;
      } else {
        const text = decodeCSS(part).replace(/\/\*[\s\S]*?\*\//g, " ").trim();
        if (/^generic\(\s*(?:kai|fangsong)\s*\)$/i.test(text)) return true;
        const variable = text.match(/^var\(([\s\S]*)\)$/i);
        if (variable) {
          const fallback = familyList(variable[1]).slice(1).join(",");
          if (fallback) pending.push(fallback);
        }
      }
    }
    return false;
  }
  function chineseFontFamilies(font, options) {
    const names = fontNames(font);
    const selected = names.length === 1 && names[0].toLowerCase() === "pingfang ui sc" ? [names[0], "PingFang SC"] : names;
    return options ? selected.flatMap(name => bodyFamilies(name, working(options))) : selected;
  }
  function bodyFontFamilies(value) {
    const settings = working(value);
    return settings[WORK].bodyFamilies ||= [...new Set([
      ...punctuationFaces(settings).map(face => face.family),
      ...fontNames(settings.cjkWesternFont).flatMap(name => bodyFamilies(name, settings)),
      ...chineseFontFamilies(settings.cjkFont, settings)
    ].map(cssString))].join(", ");
  }
  function chineseFamilies(value, options, append = true, preserveSystem = false, transformFallback = null) {
    const settings = working(options);
    if (!hasBodyFonts(settings) && !transformFallback) return value;
    const targets = settings[WORK].targets;
    const selected = fontNames(settings.cjkFont)[0]?.toLowerCase();
    const parts = familyList(value);
    const group = bodyFontFamilies(settings);
    const typedGroup = list => chineseFontFamilies(list, settings).map(cssString).join(", ");
    const nonSans = hasChineseNonSans(value) || settings.replaceSerif && hasSerif(value);
    const alreadySerif = parts.some(isSerifAlias);
    let found = alreadySerif;
    const generated = new Set();
    const emit = group => familyList(group).map(part => part.trim()).filter(part => {
      const name = familyName(part);
      if (generated.has(name)) return false;
      generated.add(name); return true;
    }).join(", ");
    const result = parts.map((part, i) => {
      const name = familyName(part);
      if (settings.replaceSerif && isSerifTarget(part)) {
        found = true;
        return alreadySerif ? part : [emit(serifFamilies(settings, name !== "times new roman")), part.trim()].filter(Boolean).join(", ");
      }
      if ((settings.replaceSong && SONG_FONTS.has(name)) || (settings.replaceKai && KAI_FONTS.has(name))) {
        found = true;
        return emit(typedGroup(SONG_FONTS.has(name) ? settings.songFont : settings.kaiFont));
      }
      if (name === null) {
        if (settings.replaceKai && /^generic\(\s*kai\s*\)$/i.test(decodeCSS(part).trim())) { found = true; return emit(typedGroup(settings.kaiFont)); }
        const opening = part.indexOf("(");
        if (opening >= 0 && decodeCSS(part.slice(0, opening).trim()).toLowerCase() === "var" && part.trimEnd().endsWith(")")) {
          const closing = part.lastIndexOf(")");
          const args = familyList(part.slice(opening + 1, closing));
          if (args.length > 1) {
            const fallback = args.slice(1).join(",");
            const replacement = transformFallback ? transformFallback(fallback) : chineseFamilies(fallback, settings, false, preserveSystem);
            if (replacement !== fallback) {
              found = true;
              return part.slice(0, opening + 1) + args[0] + "," + replacement + part.slice(closing);
            }
          }
        }
      }
      if ((nonSans || preserveSystem === true) && systemNames.has(name)) return part;
      if (settings.cjkMode !== "off" && (name === selected || targets.has(name))) {
        found = true;
        return typeof preserveSystem === "function" && systemNames.has(name) ? preserveSystem(part, group) : emit(group);
      }
      if (name !== null) generated.add(name);
      return part;
    }).filter(part => part.trim()).join(",");
    return settings.cjkMode !== "off" && !found && append && !nonSans ? result + ", " + emit(group) : result;
  }
  function variableReferences(value) {
    const result = new Set();
    for (let i = 0; i < value.length;) {
      if (value.startsWith("/*", i)) { const end = value.indexOf("*/", i + 2); i = end < 0 ? value.length : end + 2; continue; }
      if (value[i] === '"' || value[i] === "'") {
        const quote = value[i++];
        while (i < value.length) { if (value[i] === "\\") { i += 2; continue; } if (value[i++] === quote) break; }
        continue;
      }
      if (value[i] === "\\" || /[\w-]/.test(value[i]) || value.charCodeAt(i) >= 128) {
        const start = i;
        while (i < value.length) {
          if (value[i] === "\\") { const match = value.slice(i).match(/^\\(?:[\da-f]{1,6}(?:\r\n|[\t\n\f\r ])?|[^\r\n\f])/i); if (!match) break; i += match[0].length; continue; }
          if (!(/[\w-]/.test(value[i]) || value.charCodeAt(i) >= 128)) break;
          i++;
        }
        const name = decodeCSS(value.slice(start, i));
        if (i === start) { i++; continue; }
        if (value[i] === "(" && name.toLowerCase() === "var") {
          i++;
          while (i < value.length) {
            if (/[\t\r\n\f ]/.test(value[i])) { i++; continue; }
            if (value.startsWith("/*", i)) { const end = value.indexOf("*/", i + 2); i = end < 0 ? value.length : end + 2; continue; }
            break;
          }
          const begin = i;
          while (i < value.length) {
            if (value[i] === "\\") { const match = value.slice(i).match(/^\\(?:[\da-f]{1,6}(?:\r\n|[\t\n\f\r ])?|[^\r\n\f])/i); if (!match) break; i += match[0].length; continue; }
            if (!(/[\w-]/.test(value[i]) || value.charCodeAt(i) >= 128)) break;
            i++;
          }
          const reference = decodeCSS(value.slice(begin, i));
          if (reference.startsWith("--")) result.add(reference);
        }
        continue;
      }
      i++;
    }
    return result;
  }
  // 按字段合并草稿，保留其他窗口的新设置和同域名规则的独立编辑。
  function mergeDraft(base, draft, latest) {
    const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const merge = (before, edited, current) => Object.fromEntries([...new Set([...Object.keys(current), ...Object.keys(edited)])]
      .map(key => [key, equal(edited[key], before[key]) ? current[key] : edited[key]]));
    const result = merge(base, draft, latest);
    if (equal(base.siteRules, draft.siteRules)) return result;
    const index = rules => {
      const counts = new Map();
      return new Map((rules || []).map(rule => {
        const domain = parseDomain(rule.domain);
        const name = domain ? domain.host + ":" + (domain.port || "") : rule.domain;
        const count = counts.get(name) || 0; counts.set(name, count + 1);
        return [name + "\0" + count, rule];
      }));
    };
    const before = index(base.siteRules), edited = index(draft.siteRules), current = index(latest.siteRules);
    const order = equal([...before.keys()], [...edited.keys()]) ? [...current.keys(), ...edited.keys()] : [...edited.keys(), ...current.keys()];
    result.siteRules = [...new Set(order)].flatMap(key => {
      if (before.has(key) && !edited.has(key)) return [];
      if (!edited.has(key)) return current.has(key) ? [current.get(key)] : [];
      if (!current.has(key)) return before.has(key) && equal(before.get(key), edited.get(key)) ? [] : [edited.get(key)];
      return [merge(before.get(key) || {}, edited.get(key), current.get(key))];
    });
    return result;
  }
  function writeSettings(storage, change) {
    return navigator.locks.request("spf-settings-write", async () => {
      const latest = normalize((await storage.get("settings")).settings);
      const value = change(latest);
      await storage.set({ settings: value });
      return value;
    });
  }
  const FONT_STYLE_KEYWORDS = new Set(["normal", "italic", "oblique"]);
  const FONT_STRETCH_KEYWORDS = new Set([
    "ultra-condensed", "extra-condensed", "condensed", "semi-condensed",
    "semi-expanded", "expanded", "extra-expanded", "ultra-expanded"
  ]);
  const FONT_WEIGHT_KEYWORDS = new Set(["bold", "bolder", "lighter"]);
  const FONT_SIZE_KEYWORDS = new Set([
    "xx-small", "x-small", "small", "medium", "large", "x-large", "xx-large", "xxx-large",
    "smaller", "larger", "math"
  ]);
  const FONT_LENGTH_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:%|px|em|rem|ex|rex|cap|rcap|ch|rch|ic|ric|lh|rlh|vw|vh|vi|vb|vmin|vmax|svw|svh|lvw|lvh|dvw|dvh|cm|mm|q|in|pc|pt|cqw|cqh|cqi|cqb|cqmin|cqmax)$/i;
  const FONT_ANGLE_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:deg|rad|grad|turn)$/i;
  const FONT_NUMBER_RE = /^\d+(?:\.\d+)?$/;
  const FONT_MATH_FN_RE = /^(?:calc|min|max|clamp)\(/i;
  function fontTokens(value) {
    const tokens = [];
    for (let i = 0; i < value.length;) {
      if (/\s/.test(value[i])) { i++; continue; }
      if (value.startsWith("/*", i)) { const end = value.indexOf("*/", i + 2); i = end < 0 ? value.length : end + 2; continue; }
      if (value[i] === "/" || value[i] === ",") { tokens.push({ kind: value[i], start: i, end: i + 1, text: value[i] }); i++; continue; }
      const start = i;
      let depth = 0, quote = "";
      while (i < value.length) {
        if (value[i] === "\\") { i += 2; continue; }
        if (quote) { if (value[i] === quote) quote = ""; i++; continue; }
        if (value[i] === '"' || value[i] === "'") { quote = value[i++]; continue; }
        if (value.startsWith("/*", i)) {
          if (!depth) break;
          const end = value.indexOf("*/", i + 2); i = end < 0 ? value.length : end + 2; continue;
        }
        if (value[i] === "(") { depth++; i++; continue; }
        if (value[i] === ")") { if (depth > 0) depth--; i++; if (!depth) break; continue; }
        if (!depth && (/\s/.test(value[i]) || value[i] === "/" || value[i] === ",")) break;
        i++;
      }
      tokens.push({ kind: "word", start, end: i, text: value.slice(start, i) });
    }
    return tokens;
  }
  function isFontSizeToken(text) {
    const lower = decodeCSS(text).toLowerCase();
    return lower === "0" || FONT_SIZE_KEYWORDS.has(lower) || FONT_LENGTH_RE.test(lower) || FONT_MATH_FN_RE.test(lower);
  }
  function isFontPrefixToken(text) {
    const lower = decodeCSS(text).toLowerCase();
    if (FONT_STYLE_KEYWORDS.has(lower) || lower === "small-caps" || FONT_WEIGHT_KEYWORDS.has(lower) || FONT_STRETCH_KEYWORDS.has(lower)) return true;
    if (!FONT_NUMBER_RE.test(lower)) return false;
    const weight = Number(lower);
    return weight >= 1 && weight <= 1000;
  }
  function isVarToken(text) {
    const opening = text.indexOf("(");
    return opening > 0 && decodeCSS(text.slice(0, opening).trim()).toLowerCase() === "var" && text.endsWith(")");
  }
  // 拆分含 var() 的 CSS font 简写，识别整段变量引用或前置字号行高与字体列表边界。
  function splitFontShorthand(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    const tokens = fontTokens(value);
    if (!tokens.length) return null;
    if (tokens.length === 1 && isVarToken(tokens[0].text)) {
      const variable = leadingVariable(tokens[0].text);
      return variable ? { kind: "var", variable } : null;
    }
    let sizeIndex = -1;
    for (let j = 0; j < tokens.length; j++) {
      if (tokens[j].kind !== "word") break;
      if (isFontSizeToken(tokens[j].text)) { sizeIndex = j; break; }
      if (isFontPrefixToken(tokens[j].text)) {
        if (decodeCSS(tokens[j].text).toLowerCase() === "oblique" && j + 1 < tokens.length && tokens[j + 1].kind === "word" && FONT_ANGLE_RE.test(tokens[j + 1].text)) j++;
        continue;
      }
      if (isVarToken(tokens[j].text)) continue;
      break;
    }
    let familyIndex = -1;
    if (sizeIndex >= 0) {
      let i = sizeIndex + 1;
      if (i < tokens.length && tokens[i].kind === "/") {
        i++;
        if (i >= tokens.length || tokens[i].kind !== "word") return null;
        i++;
      }
      familyIndex = i;
    } else {
      const slash = tokens.findIndex(token => token.kind === "/");
      if (slash > 0 && tokens.slice(0, slash).every(token => token.kind === "word" && (isFontPrefixToken(token.text) || isFontSizeToken(token.text) || isVarToken(token.text)))
          && slash + 1 < tokens.length && tokens[slash + 1].kind === "word") {
        familyIndex = slash + 2;
      }
    }
    if (familyIndex < 0 || familyIndex >= tokens.length || tokens[familyIndex].kind !== "word") return null;
    const start = tokens[familyIndex].start;
    const family = value.slice(start).trim();
    return family ? { kind: "family", prefix: value.slice(0, start), family } : null;
  }
  function liftPunctuation(result, faces) {
    const names = new Set(faces.map(face => face.family.toLowerCase()));
    const head = [...new Set(faces.map(face => cssString(face.family)))].join(", ");
    const rest = familyList(result).filter(part => !names.has(familyName(part))).join(",").trimStart();
    return rest ? head + ", " + rest : head;
  }
  function prepend(value, options, append = true, preserveSystem = !append, mirror = null, lift = true) {
    const family = value.trim();
    if (!family || /^(?:inherit|initial|unset|revert|revert-layer)$/i.test(family) || family.startsWith(prefix)) return value;
    const settings = working(options);
    const faces = punctuationFaces(settings);
    const result = chineseFamilies(value, settings, append, preserveSystem);
    if (!faces.length) return result;
    const names = new Set(faces.map(face => face.family.toLowerCase()));
    const skip = skipLeadingPunctuation(value);
    const first = leadingVariable(value);
    const hasInjected = familyList(result).some(part => names.has(familyName(part)));
    // 命中无衬线首项，或非衬线非等宽声明带入标点字体时，将标点字体提到绝对首位并去重。
    if (hasSans(value, settings) || (lift && !skip && !first && (hasInjected || lift === "force"))) {
      return liftPunctuation(result, faces);
    }
    if (!first) return result;
    const parts = familyList(result);
    const rewritten = leadingVariable(parts[0]);
    if (!rewritten) return result;
    const nextLift = skip ? false : lift === "force" || (lift && hasInjected) ? "force" : lift;
    const name = mirror?.(first.name, nextLift === "force");
    const fallback = first.fallback === null ? "" : "," + prepend(first.fallback, settings, false, preserveSystem, mirror, nextLift);
    if (!name && first.fallback === null) return result;
    // 专用变量仅用于首项，其他位置继续使用网站原变量。
    parts[0] = "var(" + (name || parts[0].slice(parts[0].indexOf("(") + 1).split(",")[0].trim()) + fallback + ")";
    return parts.join(",");
  }
  globalThis.SPF = Object.freeze({ writeSettings, mergeDraft, matchRule, FAMILY, CHINESE_FONTS, SYSTEM_FONTS, DEFAULT_TARGETS, PUNCTUATION_TARGETS, SERIF_SHARED_RANGE, CHANNEL, GROUPS, normalize, normalizeFontAliases, fontAlias, weightRange, normalizeWeight, parseDomain, effective, characters, unicodeRange, cssString, localFontSources, prepend, prefix, familyList, familyName, fontNames, punctuationFaces, serifFaces, fontFaces, hasSans, hasSerif, hasSerifFamily, hasMonospace, skipLeadingPunctuation, splitFontShorthand, leadingVariable, firstVariableReferences, hasChineseNonSans, chineseFontFamilies, bodyFontFamilies, chineseFamilies, variableReferences, hasBodyFonts, hasFonts });
})();
