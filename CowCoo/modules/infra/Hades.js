const Silent_Method = () => {};

const Silent_Hades = { O: Silent_Method, D: Silent_Method, W: Silent_Method, E: Silent_Method };

const Hades_Keys = ["O", "W", "E", "D"];

const isHades = (value) => {
  if (!value) return false;
  return Hades_Keys.every((key) => typeof value[key] === "function");
};

const As_Hades = (value) => {
  if (!value) return null;
  if (typeof value !== "object" && typeof value !== "function") return null;
  const carries = Hades_Keys.some((key) => typeof value[key] === "function");
  if (!carries) return null;
  if (isHades(value)) return value;
  const Facade = Object.create(value);
  for (const key of Hades_Keys) {
    if (typeof Facade[key] !== "function") Facade[key] = Silent_Method;
  }
  return Facade;
};

const Resolve_Hades = (ctx = {}, logger = null, fallback = null) => {
  const Direct = As_Hades(logger);
  if (Direct) return Direct;
  const Get = typeof ctx?.getHades === "function" ? ctx.getHades : null;
  if (Get) {
    try {
      const Facade = As_Hades(Get(logger));
      if (Facade) return Facade;
    } catch {}
  }
  const Ctx_Hades = As_Hades(ctx?.Hades);
  if (Ctx_Hades) return Ctx_Hades;
  const Ctx_Logger = As_Hades(ctx?.logger);
  if (Ctx_Logger) return Ctx_Logger;
  const Build = typeof ctx?.HadesEntry === "function" ? ctx.HadesEntry : null;
  if (Build) {
    try {
      const Base = logger ?? ctx?.logger ?? (typeof ctx?.getCore === "function" ? ctx.getCore() : null);
      const Facade = As_Hades(Build({}, Base));
      if (Facade) return Facade;
    } catch {}
  }
  if (typeof fallback === "function") {
    try {
      const Facade = As_Hades(fallback(logger));
      if (Facade) return Facade;
    } catch {}
  }
  return Silent_Hades;
};

export { Silent_Hades, Resolve_Hades, isHades };