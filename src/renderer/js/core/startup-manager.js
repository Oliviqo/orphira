/**
 * ORPHIRA - RENDERER STARTUP MANAGER
 *
 * Координирует этапы запуска Renderer и не позволяет
 * некритическим подсистемам остановить основное приложение.
 */
class OrphiraStartupManager {
  constructor() {
    this.startedAt = performance.now();
    this.completedStages = [];
  }

  _formatError(error) {
    return (
      error?.stack ||
      error?.message ||
      error?.toString?.() ||
      String(error)
    );
  }

  _report(stage, error, critical) {
    const prefix = critical
      ? '[Startup Critical]'
      : '[Startup Optional]';
    const message =
      `${prefix} ${stage}: ${this._formatError(error)}`;

    if (critical) {
      console.error(message);
    } else {
      console.warn(message);
    }

    try {
      window.api?.logError?.(message);
    } catch (reportError) {
      console.warn(
        '[Startup] Не удалось передать ошибку в Main Process:',
        reportError
      );
    }
  }

  _recordCompleted(stage) {
    this.completedStages.push({
      stage,
      completedAt: Math.round(
        performance.now() - this.startedAt
      )
    });
  }

  withTimeout(promise, timeoutMs, stage) {
    return new Promise((resolve, reject) => {
      let settled = false;

      const timeoutId = setTimeout(() => {
        if (settled) {
          return;
        }

        settled = true;
        reject(
          new Error(
            `Startup stage timed out after ${timeoutMs} ms: ${stage}`
          )
        );
      }, timeoutMs);

      Promise.resolve(promise).then(
        value => {
          if (settled) {
            return;
          }

          settled = true;
          clearTimeout(timeoutId);
          resolve(value);
        },
        error => {
          if (settled) {
            return;
          }

          settled = true;
          clearTimeout(timeoutId);
          reject(error);
        }
      );
    });
  }

  async runCritical(stage, task, timeoutMs = 15000) {
    try {
      const result = await this.withTimeout(
        Promise.resolve().then(task),
        timeoutMs,
        stage
      );

      this._recordCompleted(stage);
      return result;
    } catch (error) {
      this._report(
        stage,
        error,
        true
      );
      throw error;
    }
  }

  async runOptional(stage, task, timeoutMs = 8000) {
    try {
      const result = await this.withTimeout(
        Promise.resolve().then(task),
        timeoutMs,
        stage
      );

      this._recordCompleted(stage);
      return result;
    } catch (error) {
      this._report(
        stage,
        error,
        false
      );
      return null;
    }
  }

  startOptional(stage, task, timeoutMs = 8000) {
    this.runOptional(
      stage,
      task,
      timeoutMs
    ).catch(error => {
      this._report(
        stage,
        error,
        false
      );
    });
  }

  markReady() {
    const elapsed =
      Math.round(
        performance.now() - this.startedAt
      );

    console.info(
      `[Startup] Renderer ready in ${elapsed} ms`,
      this.completedStages
    );
  }
}

window.StartupManager =
  new OrphiraStartupManager();