import path from "node:path";

const Template_Route_Map = Object.fromEntries(
  [
    ["comm_list.html", "community"],
    ["comm_ops.html", "community"],
    ["error_report.html", ""],
    ["help.html", "help"],
    ["core_repo_download.html", "sync"],
    ["download.html", "sync"],
    ["speedtest.html", "sync"],
    ["update.html", "sync"],
    ["banlist.html", "filter"],
    ["decode_stats.html", "tools"],
    ["visualize.html", "filter"],
    ["galleryrmap.html", "tools"],
    ["git_event_switch.html", "push"],
    ["git_notice.html", "push"],
    ["git_push_list.html", "push"],
    ["gateway_list.html", "tools"],
    ["push_help.html", "help"],
    ["search_helper.html", "tools"],
    ["sentinel_diag.html", "tools"],
    ["setpanel.html", "settings"],
    ["setpanel_advanced.html", "settings"],
    ["status.html", "tools"],
    ["queue.html", "tools"],
    ["stock_detail.html", "stock"],
    ["stock_help.html", "help"],
    ["nemesis_help.html", "help"],
    ["stock_market.html", "stock"],
    ["stock_watch.html", "stock"],
    ["crypto_market.html", "tools"],
    ["crypto_help.html", "help"],
    ["fund_quote.html", "fund"],
    ["fund_watch.html", "fund"],
    ["fund_rank.html", "fund"],
    ["fund_help.html", "help"],
    ["weather.html", "tools"],
    ["aphrodite_help.html", "help"],
    ["aphrodite_gallery.html", "tools"]
  ].map(([name, localSubPath]) => [name, { localSubPath }])
);

export async function Resolve_Template_Path(tplName, ctx = {}) {
  const { Ananke, Nomos, mainDirname = "", opsPath = "" } = ctx;
  const normalized = String(tplName || "")
    .replace(/\\/g, "/")
    .trim()
    .replace(/^\/+/, "");
  if (!normalized) {
    return { success: false, data: null, error: new Error("模板为空") };
  }
  const baseName = normalized.split("/").pop();
  const route = Template_Route_Map[baseName];
  if (!route) {
    return { success: false, data: null, error: new Error(`未知模板：${normalized}；可用模板为 ${Object.keys(Template_Route_Map).join("、")}`) };
  }

  const searchRoots = [];
  if (Nomos.isDeployed) searchRoots.push(path.join(opsPath, "resources", "html"));
  searchRoots.push(path.join(mainDirname, "CowCoo", "resources", "html"));
  searchRoots.push(path.join(Nomos.ResPoolDir, "resources", "html"));

  const candidates = [];
  const addCandidates = (relativePath) => {
    const clean = String(relativePath || "").replace(/\\/g, "/").replace(/^\/+/, "");
    if (!clean) return;
    for (const root of searchRoots) {
      const candidate = path.join(root, ...clean.split("/"));
      if (!candidates.includes(candidate)) candidates.push(candidate);
    }
  };
  addCandidates(normalized);
  const canonicalPath = route.localSubPath ? `${route.localSubPath}/${baseName}` : baseName;
  addCandidates(canonicalPath);
  if (route.localSubPath && route.localSubPath !== "tools") addCandidates(`tools/${baseName}`);

  for (const candidate of candidates) {
    try {
      const content = await Ananke.readFile(candidate, "utf-8");
      if (content) return { success: true, data: content, path: candidate };
    } catch (err) {}
  }

  const missing = new Error(`模板未找到：${normalized}`);
  missing.code = "E_Template_Not_Found";
  missing.template = normalized;
  missing.searchRoots = [...searchRoots];
  return {
    success: false,
    data: null,
    error: missing
  };
}

export async function Get_Template(filename, ctx = {}) {
  const route = Template_Route_Map[filename];
  if (!route) return { success: false, data: null, error: new Error("未知模板") };
  const tplName = route.localSubPath ? `${route.localSubPath}/${filename}` : filename;
  return await Resolve_Template_Path(tplName, ctx);
}
