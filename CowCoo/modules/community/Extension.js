import { Community } from "./index.js";

let CommunitySource = null;
let Terminated = false;

export function Mount(ctx = {}) {
  if (Terminated) throw new Error("社区图库这套功能已经停了，重载插件之后会重新加载");
  if (!CommunitySource) {
    const result = Community(ctx);
    CommunitySource = result;
    if (result.PluginClass) {
      try {
        const mounting = ctx.mountPlugin?.(result.PluginClass);
        Promise.resolve(mounting).catch(() => {
          result.terminate?.();
          if (CommunitySource === result && !Terminated) CommunitySource = null;
        });
      } catch (error) {
        result.terminate?.();
        CommunitySource = null;
        throw error;
      }
    }
  }
  return CommunitySource;
}

export function terminate() {
  if (Terminated) return;
  Terminated = true;
  CommunitySource?.terminate?.();
}

export default { name: "community", label: "社区图库", Mount, terminate };
