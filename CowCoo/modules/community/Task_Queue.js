class CommunityTaskError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "CommunityTaskError";
    this.code = code;
  }
}

class CommunityTaskQueue {
  constructor(name, mutex, options = {}, Pheme = null) {
    this.name = name;
    this._mutex = mutex;
    this._Pheme = Pheme;
    this._cooldownMs = options.cooldownMs ?? 300000;
    this._maxQueueSize = options.maxQueueSize ?? 5;
    this._cerberus = options.cerberus ?? null;
    this._lastReleaseTime = 0;
    this._pendingCount = 0;
    this._totalProcessed = 0;
    this._Active = new Set();
    this._Terminated = false;
  }

  _Termination_Error() {
    return new CommunityTaskError("图库任务已停止，这次不再执行", "Queue_Terminated");
  }

  async _Acquire_Ticket(id, controller) {
    if (this._Terminated || controller.signal.aborted) throw this._Termination_Error();
    let onAbort = null;
    const cancellation = new Promise((_, reject) => {
      onAbort = () => reject(this._Termination_Error());
      controller.signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      const acquisition = this._mutex.acquire(id, 0, false);
      const guarded = Promise.resolve(acquisition).then((ticket) => {
        if (controller.signal.aborted) this._mutex.release(ticket.key, ticket.token);
        return ticket;
      });
      return await Promise.race([guarded, cancellation]);
    } finally {
      controller.signal.removeEventListener("abort", onAbort);
    }
  }

  async _Wait_For_Cooldown(waitMs, controller) {
    if (waitMs <= 0) return;
    if (controller.signal.aborted) throw this._Termination_Error();
    let timer = null;
    let onAbort = null;
    try {
      await new Promise((resolve, reject) => {
        onAbort = () => {
          if (timer) clearTimeout(timer);
          reject(this._Termination_Error());
        };
        controller.signal.addEventListener("abort", onAbort, { once: true });
        timer = setTimeout(resolve, waitMs);
      });
    } finally {
      if (timer) clearTimeout(timer);
      controller.signal.removeEventListener("abort", onAbort);
    }
  }

  async run(taskFn, options = {}) {
    const {
      id = "Unknown",
      ttl = 0,
      skipCooldown = false,
      taskLabel = id,
      e = null
    } = options;

    const notify = async (msg) => {
      if (e && this._Pheme) {
        try { await this._Pheme.quote(e, msg); } catch {}
      }
    };

    if (this._Terminated) throw this._Termination_Error();
    if (this._pendingCount >= this._maxQueueSize) {
      throw new CommunityTaskError(
        `排队任务有点多（上限 ${this._maxQueueSize} 个），稍后再发一次`,
        "Queue_Full"
      );
    }

    const controller = new AbortController();
    this._Active.add(controller);
    let ticket = null;
    let pending = false;
    let started = false;
    let suspended = false;
    let noOp = false;
    let timeoutTimer = null;
    let TTLDeadline = ttl > 0 ? performance.now() + ttl : 0;
    const Release_Pending = () => {
      if (!pending) return;
      pending = false;
      if (this._pendingCount > 0) this._pendingCount--;
    };
    const TTLExpired = () => {
      controller.abort("TTL_Expired");
    };
    const armTTLTimer = () => {
      if (controller.signal.aborted) return;
      if (timeoutTimer) clearTimeout(timeoutTimer);
      timeoutTimer = null;
      if (TTLDeadline <= 0) return;
      const remaining = TTLDeadline - performance.now();
      if (remaining <= 0) {
        TTLExpired();
        return;
      }
      timeoutTimer = setTimeout(TTLExpired, remaining);
    };

    try {
      const stats = this._mutex.getStats();
      if (stats.locked) {
        pending = true;
        this._pendingCount++;
        const queuePos = this._pendingCount;
        const elapsedMin = Math.floor(stats.uptime / 60000);
        await notify(
          `⏳ 任务 [${taskLabel}] 已排队（第 ${queuePos} 位）\n` +
          `前面那批已经跑了 ${elapsedMin} 分钟\n` +
          `轮到你这批会自动开始，不用重复发指令。`
        );
      }

      ticket = await this._Acquire_Ticket(id, controller);
      Release_Pending();

      if (!skipCooldown && this._lastReleaseTime > 0) {
        const cooldownRemaining = this._cooldownMs - (performance.now() - this._lastReleaseTime);
        if (cooldownRemaining > 0) {
          const cooldownSec = Math.ceil(cooldownRemaining / 1000);
          await notify(`任务 [${taskLabel}] 先等一下（冷却 ${cooldownSec} 秒）...`);
          await this._Wait_For_Cooldown(cooldownRemaining, controller);
        }
      }

      if (controller.signal.aborted) throw this._Termination_Error();
      if (ttl > 0) armTTLTimer();
      const ctx = {
        suspend: async (reason = "manual") => {
          if (suspended) return;
          suspended = true;
          this._mutex.release(ticket.key, ticket.token);
          await notify(`任务 [${taskLabel}] 先停下来了（${reason}）`);
        },
        resume: async () => {
          if (!suspended) return;
          suspended = false;
          ticket = await this._Acquire_Ticket(id, controller);
        },
        markNoOp: () => {
          noOp = true;
        },
        pulse: (extraMs = 0) => {
          if (TTLDeadline <= 0) return;
          TTLDeadline = performance.now() + (extraMs > 0 ? extraMs : ttl);
          armTTLTimer();
        }
      };

      started = true;
      const scheduleCommunity = this._cerberus?.getInstance?.()?.schedule;
      if (typeof scheduleCommunity === "function") {
        return await scheduleCommunity(
          {
            channel: options.channel || "network_git",
            priority: options.priority ?? "P2",
            orderingKey: options.orderingKey || `community:${id}`,
            kind: options.kind || `community:${id}`,
            signal: controller.signal
          },
          (taskCtx) => taskFn(taskCtx?.signal || controller.signal, ctx)
        );
      }
      return await taskFn(controller.signal, ctx);
    } catch (err) {
      if (controller.signal.aborted && controller.signal.reason === "TTL_Expired") {
        throw new CommunityTaskError(`任务等待超时（${ttl}ms）`, "TTL_Expired");
      }
      if (this._Terminated || controller.signal.reason === "Queue_Terminated") throw this._Termination_Error();
      throw err;
    } finally {
      Release_Pending();
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (ticket) this._mutex.release(ticket.key, ticket.token);
      if (started && !skipCooldown && !suspended && !noOp) this._lastReleaseTime = performance.now();
      if (started) this._totalProcessed++;
      this._Active.delete(controller);
    }
  }

  getStats() {
    const metaStats = this._mutex.getStats();
    const cooldownRemaining =
      this._lastReleaseTime > 0
        ? Math.max(0, this._cooldownMs - (performance.now() - this._lastReleaseTime))
        : 0;
    return {
      ...metaStats,
      pendingCount: this._pendingCount,
      totalProcessed: this._totalProcessed,
      cooldownRemainingMs: cooldownRemaining,
      cooldownActive: cooldownRemaining > 0
    };
  }

  emergencyReset(reason) {
    this._mutex.emergencyReset(reason);
    this._pendingCount = 0;
    this._lastReleaseTime = 0;
  }

  terminate() {
    if (this._Terminated) return;
    this._Terminated = true;
    for (const controller of this._Active) controller.abort("Queue_Terminated");
    this._pendingCount = 0;
    this._lastReleaseTime = 0;
  }
}

export { CommunityTaskQueue, CommunityTaskError };
export default CommunityTaskQueue;
