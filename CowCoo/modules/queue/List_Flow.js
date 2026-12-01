import { Resolve_Hades } from "../infra/Hades.js";

export function List_Flow(ctx = {}) {
  const { arc, Pheme, DocHub } = ctx;
  const Hades = Resolve_Hades(ctx);

  return {
    async FetchList(e) {
      if (!(await this.initMBT(e))) return true;
      try {
        await this.mutex.run(
          async () => {
            await arc.Load();
            const items = arc.List();
            if (items.length === 0) {
              return Pheme.quote(e, "现在还没有用下载器装过插件");
            }

            const lines = ["---『咕咕牛下载器』已安装列表---", ""];
            for (const item of items) {
              lines.push(`📦 ${item.alias}`);
              lines.push(`   URL: ${item.url}`);
              lines.push(`   平台：${item.platform} · 作者：${item.ownerName}`);
              lines.push(`   依赖：${item.depsManager || "未安装"} · 增强下载：${item.usedAlgorithm ? "是" : "否"}`);
              if (item.transport === "batch") lines.push(`   下载方式：分批断点`);
              if (item.mirrorPrefix) lines.push(`   镜像：${item.mirrorPrefix}`);
              lines.push(`   安装：${item.installDateDisplay}`);
              lines.push(`   更新：${item.lastUpdateDisplay}`);
              lines.push("");
            }
            lines.push(`共 ${items.length} 个插件`);
            await Pheme.send(e, lines.join("\n"));
          },
          { priority: 20 }
        );
      } catch (err) {
        Hades.E("获取下载列表失败:", err);
        if (DocHub?.report) {
          await DocHub.report(e, "咕咕牛下载列表", err, "", Hades);
        } else {
          await Pheme.quote(e, "下载列表没取到，稍后再发一次 #咕咕牛下载列表 试试。");
        }
      }
      return true;
    }
  };
}

export default { List_Flow };
