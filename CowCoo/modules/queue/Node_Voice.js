import { Unseal_Text } from "../infra/Calypso.js";
import { Resolve_Hades } from "../infra/Hades.js";

const Gh_Clone_Prefix = Unseal_Text(["RuE7wWiNQL", "66snvAIsbc", "z9XS_jtq"]);

export function Node_Voice(ctx = {}) {
  const { Hermes, DFC } = ctx;

  const Test_Voice_3x3 = async (logger) => {
    const Hades = Resolve_Hades(ctx, logger);
    const timeoutDuration = DFC.ProxyRepoTimeout || 5000;
    const BatchSize = 3;

    const AllNodes = (DFC.F2Pool || []).slice().sort((a, b) => (a.priority || 999) - (b.priority || 999));
    if (AllNodes.length === 0) {
      return [{ name: "GitHub", ClonePrefix: Gh_Clone_Prefix, protocol: "HTTPS", speed: Infinity }];
    }

    const targetRawUrl = await Hermes.getRandomRawTarget(Hades);
    if (!targetRawUrl) {
      return [{ name: "GitHub", ClonePrefix: Gh_Clone_Prefix, protocol: "HTTPS", speed: Infinity }];
    }

    for (let i = 0; i < AllNodes.length; i += BatchSize) {
      const batch = AllNodes.slice(i, i + BatchSize);

      const results = await Promise.allSettled(
        batch.map(async (proxy) => {
          const result = {
            name: proxy.name || "未命名",
            priority: proxy.priority || 999,
            ClonePrefix: proxy.ClonePrefix,
            TestUrlPrefix: proxy.TestUrlPrefix,
            protocol: "HTTP",
            speed: Infinity
          };
          let testUrl = "";
          if (proxy.name === "GitHub") {
            testUrl = targetRawUrl;
          } else if (proxy.TestUrlPrefix) {
            testUrl = Hermes.BuildMirrProbe(proxy.TestUrlPrefix, targetRawUrl);
          }
          if (testUrl) {
            try {
              const latResult = await Hermes.ProbeSpeed(testUrl, timeoutDuration);
              if (latResult.success) result.speed = latResult.data;
            } catch {}
          }
          return result;
        })
      );

      const survivors = results
        .filter((r) => r.status === "fulfilled" && r.value.speed !== Infinity)
        .map((r) => r.value);

      if (survivors.length > 0) {
        return survivors.sort((a, b) => a.speed - b.speed);
      }
    }

    return [{ name: "GitHub", ClonePrefix: Gh_Clone_Prefix, protocol: "HTTPS", speed: Infinity }];
  };

  return { Test_Voice_3x3 };
}

export default { Node_Voice };
