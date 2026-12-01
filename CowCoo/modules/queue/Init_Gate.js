import { Resolve_Hades } from "../infra/Hades.js";

export function Init_Gate(ctx = {}) {
  const { MiaoPluginMBT, Pheme } = ctx;
  return {
    async initMBT(e) {
      const Hades = Resolve_Hades(ctx, this.logger);
      const states = MiaoPluginMBT.LifecycleStates;
      const lifecycleState = MiaoPluginMBT._getLifecycleState();

      if (lifecycleState === states.TEARING_DOWN) {
        await Pheme.notReady(e);
        return false;
      }

      if (lifecycleState === states.UNINITIALIZED) {
        try {
          await MiaoPluginMBT.init(Hades);
        } catch {}
      }

      if (MiaoPluginMBT.InitPromise) {
        await MiaoPluginMBT.InitPromise;
      }

      if (MiaoPluginMBT._getLifecycleState() !== states.READY) {
        await Pheme.notReady(e);
        return false;
      }

      return true;
    }
  };
}

export default { Init_Gate };
