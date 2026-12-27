export function Deck(ctx = {}) {
  const { Store = null, Hades = null } = ctx;

  const Call = async (name, args, fallback) => {
    if (typeof Store?.[name] === "function") {
      try {
        return await Store[name](...args);
      } catch (err) {
        Hades?.W?.("基金存储操作失败: " + name + " " + (err?.message ?? err));
        return fallback;
      }
    }
    return fallback;
  };

  const Nav_Upsert = (code, rows, meta) => Call("FD_Nav_Upsert", [code, rows, meta], true);
  const Nav_Range = (code, fromDate, toDate) => Call("FD_Nav_Range", [code, fromDate, toDate], []);
  const Profile_Get = (code) => Call("FD_Profile_Get", [code], null);
  const Profile_Save = (code, profile, meta) => Call("FD_Profile_Save", [code, profile, meta], true);
  const Avatar_Get = (managerId) => Call("FD_Avatar_Get", [managerId], null);
  const Avatar_Save = (managerId, row) => Call("FD_Avatar_Save", [managerId, row], true);
  const Avatar_Due_List = (now, limit) => Call("FD_Avatar_Due_List", [now, limit], []);
  const Disclosure_Get = (code, kind) => Call("FD_Disclosure_Get", [code, kind], null);
  const Disclosure_Save = (code, kind, reportDate, rows, meta) => Call("FD_Disclosure_Save", [code, kind, reportDate, rows, meta], true);
  const Watch_List = (uid) => Call("FD_Watch_List", [uid], []);
  const Watch_Add = (uid, rows) => Call("FD_Watch_Add", [uid, rows], true);
  const Watch_Update = (uid, code, patch) => Call("FD_Watch_Update", [uid, code, patch], false);
  const Watch_Remove = (uid, codes) => Call("FD_Watch_Remove", [uid, codes], true);
  const Watch_Count = (uid) => Call("FD_Watch_Count", [uid], 0);
  const Push_Sub_List = () => Call("FD_Push_Sub_List", [], []);
  const Push_Sub_Add = (sub) => Call("FD_Push_Sub_Add", [sub], true);
  const Push_Sub_Remove = (key) => Call("FD_Push_Sub_Remove", [key], true);
  const Push_Sub_Bump = (key, disableAt) => Call("FD_Push_Sub_Bump", [key, disableAt], true);
  const Push_Claim = (target, slot, day) => Call("FD_Push_Claim", [target, slot, day], false);
  const Push_Release = (target, slot, day) => Call("FD_Push_Release", [target, slot, day], true);
  const Push_Mark = (target, slot, day, ok) => Call("FD_Push_Mark", [target, slot, day, ok], true);
  const Push_State_Get = (slot) => Call("FD_Push_State_Get", [slot], { slot, last_push: "", last_fail: "", last_fail_at: 0 });
  const Push_State_Save = (slot, row) => Call("FD_Push_State_Save", [slot, row], true);
  const Audit_Append = (row) => Call("FD_Audit_Append", [row], true);
  const Prune = (options) => Call("FD_Prune", [options], 0);
  const Checkpoint = () => Call("Checkpoint", [], true);
  const Close = () => Call("Close", [], true);
  const Open = () => Call("Open", [], true);

  return {
    Nav_Upsert,
    Nav_Range,
    Profile_Get,
    Profile_Save,
    Avatar_Get,
    Avatar_Save,
    Avatar_Due_List,
    Disclosure_Get,
    Disclosure_Save,
    Watch_List,
    Watch_Add,
    Watch_Update,
    Watch_Remove,
    Watch_Count,
    Push_Sub_List,
    Push_Sub_Add,
    Push_Sub_Remove,
    Push_Sub_Bump,
    Push_Claim,
    Push_Release,
    Push_Mark,
    Push_State_Get,
    Push_State_Save,
    Audit_Append,
    Prune,
    Checkpoint,
    Close,
    Open
  };
}

export default { Deck };
