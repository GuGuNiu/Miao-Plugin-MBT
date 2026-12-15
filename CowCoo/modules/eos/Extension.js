import { Eos } from "./Eos.js";

let EosSource = null;
let Terminated = false;

export async function Mount(ctx = {}) {
  if (Terminated) throw new Error("司机社签到这套功能已经停了，重载插件之后会重新加载");
  if (!EosSource) {
    const result = Eos(ctx);
    EosSource = result;
    try {
      await result.Start();
    } catch (error) {
      result.terminate();
      if (EosSource === result) EosSource = null;
      throw error;
    }
  }
  return EosSource;
}

export function terminate() {
  if (Terminated) return;
  Terminated = true;
  EosSource?.terminate?.();
  EosSource = null;
}

export default { name: "eos", label: "司机社", Mount, terminate };
