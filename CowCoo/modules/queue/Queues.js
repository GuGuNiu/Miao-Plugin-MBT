import path from "node:path";
import { Archive } from "./Archive.js";
import { DepsInstaller } from "./Deps.js";
import { Atlas } from "../infra/Atlas.js";
import { Sisyphus } from "../infra/Sisyphus.js";
import { Ladon } from "../infra/Ladon.js";
import { Resolve_Hades } from "../infra/Hades.js";
import { Resolve_Transport, Extract_Net_Facts } from "../infra/Transport_Rules.js";
import { Branch_Probe } from "../infra/Primitives.js";
import { RawProbe } from "../infra/RawProbe.js";
import { Parse_Input } from "./Input_Rules.js";
import { Node_Voice } from "./Node_Voice.js";
import { Fetch_Transport } from "./Fetch_Transport.js";
import { Install_Flow } from "./Install_Flow.js";
import { List_Flow } from "./List_Flow.js";
import { Init_Gate } from "./Init_Gate.js";
import { Stream_Fetcher_Of, Json_Fetcher_Of, Require_Hermes } from "../infra/Hermes_Gate.js";

const Metis_Symbol = Symbol.for("Yz.CowCoo.MBT.Fetcher.Mutex.1");

export const FetchRules = [
  { reg: /^#咕咕牛下载\s+(.+)$/i, fnc: "FetchIns", permission: "master" },
  { reg: /^#咕咕牛下载列表$/i, fnc: "FetchList", permission: "master" }
];

export function Fetcher(ctx) {
  const {
    MiaoPluginMBT, Ananke, Metis,
    MBTPipeControl, DFC, YzPath, Pheme, HadesEntry, getCore,
    getHades, MBTProcPool, Cerberus, Hermes, DocHub
  } = ctx;

  const Hades = Resolve_Hades(ctx, getCore());
  const hermes = Require_Hermes(Hermes, Hades);
  const ArcPath = path.join(YzPath, "resources", "CowCoos", "Fetcher", "Archive.json");
  const ArcBase = path.dirname(ArcPath);
  const { Arc } = Archive({ Ananke, Hades, getHades, getCore });
  const arc = new Arc(ArcPath);
  const { install: DepsInstall } = DepsInstaller({ MBTPipeControl, Ananke, HadesEntry, getCore, Cerberus, Hades, getHades });
  const Existing_Mutex = globalThis[Metis_Symbol];
  if (Existing_Mutex) Existing_Mutex.syncGen?.();
  else globalThis[Metis_Symbol] = new Metis("FetcherMutex", Hades);
  const fetchMutex = globalThis[Metis_Symbol];
  const detectBranch = Branch_Probe(MBTPipeControl, YzPath);
  const Git_Runner_Timeout_Ms = 120000;
  const gitRunner = (Args) => MBTPipeControl("git", Args, { cwd: YzPath }, Git_Runner_Timeout_Ms).then((R) => R.stdout || "");
  const AtlasInst = Atlas({ basePath: ArcBase, YzPath, logger: Hades, runner: gitRunner, fetcher: Json_Fetcher_Of(hermes) });
  const SisyphusInst = Sisyphus({ logger: Hades, getHades, getCore, fetcher: Stream_Fetcher_Of(hermes) });
  const LadonInst = Ladon({ logger: Hades, getHades, getCore, sisyphus: SisyphusInst });
  const RawProbeInst = RawProbe({ Hermes, DFC, Hades, getHades, getCore });

  const Voice = Node_Voice({ Hermes, DFC, Hades, getHades, getCore });
  const Transport = Fetch_Transport({
    MBTPipeControl,
    DFC,
    YzPath,
    AtlasInst,
    RawProbeInst,
    LadonInst,
    Cerberus,
    MBTProcPool,
    MiaoPluginMBT,
    Detect_Branch: detectBranch,
    Test_Voice_3x3: Voice.Test_Voice_3x3,
    Hades,
    getHades,
    getCore,
    Resolve_Transport,
    Extract_Net_Facts
  });
  const Install = Install_Flow({ arc, Ananke, Pheme, DepsInstall, DocHub, Parse_Input, Hades, getHades, getCore });
  const List = List_Flow({ arc, Pheme, DocHub, Hades, getHades, getCore });
  const Init = Init_Gate({ MiaoPluginMBT, Pheme, Hades, getHades, getCore });

  class FetcherMBT extends plugin {
    static mutex = fetchMutex;

    constructor() {
      super({
        name: "『咕咕牛』下载器",
        dsc: "通用 Git 仓库下载器",
        event: "message",
        priority: 101,
        rule: FetchRules
      });
      this.logger = Hades;
      this.mutex = FetcherMBT.mutex;
      this.pluginsDir = path.join(YzPath, "plugins");
      arc.Load().catch(() => {});
    }

    _logErr(msg, err) {
      this.logger.E(msg, err);
    }
  }

  Object.assign(FetcherMBT.prototype, Transport, Install, List, Init);

  return { PluginClass: FetcherMBT, rules: FetchRules };
}

export default { Fetcher, FetchRules };
