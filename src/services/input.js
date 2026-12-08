/**
 * Falcon text-edit session adapted from 56dz/PenBili's verified input contract.
 */
import globalModule from 'global';

function getFalcon() {
  return typeof $falcon !== 'undefined' ? $falcon : null;
}

function readText(value) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  if (typeof value.text === 'string') return value.text;
  if (typeof value.value === 'string') return value.value;
  return '';
}

function logCleanupError(error) {
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn('[input] cleanup failed: ' + (error && error.message ? error.message : 'unknown error'));
  }
}

export class InputSession {
  constructor(runtimeModule) {
    this.runtimeModule = runtimeModule;
    this.manager = null;
    this.uuid = '';
    this.moduleHandler = null;
    this.busHandler = null;
    this.busToken = 0;
    this.pending = null;
    this.watchdog = null;
    this.page = null;
    this.deferredCloses = [];
  }

  _schedule(callback, delay) {
    if (this.page && typeof this.page.setTimeout === 'function') {
      return { token: this.page.setTimeout(callback, delay), page: this.page };
    }
    return { token: setTimeout(callback, delay), page: null };
  }

  _clearTimer(timer) {
    if (!timer) return;
    if (timer.page && typeof timer.page.clearTimer === 'function') {
      timer.page.clearTimer(timer.token);
    } else {
      clearTimeout(timer.token);
    }
  }

  _ensureManager() {
    if (!this.manager) this.manager = new this.runtimeModule.Global();
    return this.manager;
  }

  _resolvePending(result) {
    const pending = this.pending;
    this.pending = null;
    this._clearTimer(this.watchdog);
    this.watchdog = null;
    if (pending) pending.resolve(result);
  }

  _subscribe(manager) {
    let subscribed = false;
    if (!this.moduleHandler && manager.textEditFinished &&
        typeof manager.textEditFinished.on === 'function' &&
        typeof manager.textEditFinished.off === 'function') {
      this.moduleHandler = (...args) => this._handleFinished(args);
      try {
        manager.textEditFinished.on(this.moduleHandler);
        subscribed = true;
      } catch (error) {
        this.moduleHandler = null;
      }
    } else if (this.moduleHandler) {
      subscribed = true;
    }

    const falcon = getFalcon();
    if (!this.busHandler && falcon && typeof falcon.on === 'function' &&
        typeof falcon.off === 'function') {
      this.busHandler = (...args) => this._handleFinished(args);
      try {
        this.busToken = falcon.on('textEditFinished', this.busHandler);
        subscribed = true;
      } catch (error) {
        this.busHandler = null;
        this.busToken = 0;
      }
    } else if (this.busHandler) {
      subscribed = true;
    }
    return subscribed;
  }

  _unsubscribe() {
    if (this.manager && this.moduleHandler && this.manager.textEditFinished &&
        typeof this.manager.textEditFinished.off === 'function') {
      try {
        this.manager.textEditFinished.off(this.moduleHandler);
      } catch (error) {
        logCleanupError(error);
      }
    }
    this.moduleHandler = null;

    const falcon = getFalcon();
    if (this.busHandler && falcon && typeof falcon.off === 'function') {
      try {
        if (this.busToken) falcon.off('textEditFinished', this.busToken);
        else falcon.off('textEditFinished', this.busHandler);
      } catch (error) {
        logCleanupError(error);
      }
    }
    this.busHandler = null;
    this.busToken = 0;
  }

  _parseResult(args) {
    const result = { uuid: '', confirmed: false, outcome: false, canceled: false, text: '' };
    const absorb = (item, depth) => {
      if (depth > 4 || item === undefined || item === null) return;
      if (Array.isArray(item)) {
        item.forEach(value => absorb(value, depth + 1));
        return;
      }
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (/^[0-9a-f]{32}$/i.test(trimmed) || /^[0-9a-f-]{36}$/i.test(trimmed)) {
          if (!result.uuid) result.uuid = trimmed;
          return;
        }
        if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') {
          try {
            absorb(JSON.parse(trimmed), depth + 1);
            return;
          } catch (error) {
            return;
          }
        }
        if (item.length > result.text.length) result.text = item;
        return;
      }
      if (typeof item === 'boolean') {
        if (item) {
          result.confirmed = true;
          result.outcome = true;
        }
        return;
      }
      if (typeof item !== 'object') return;

      const uuid = item.uuid || item.calledTaskUuid || item.taskUuid;
      if (typeof uuid === 'string' && uuid) result.uuid = uuid;
      if (item.editConfirmed === true || item.confirmed === true) {
        result.confirmed = true;
        result.outcome = true;
      } else if (item.editConfirmed === false || item.confirmed === false) {
        result.outcome = true;
      }
      if (item.editCanceled === true || item.canceled === true) {
        result.canceled = true;
        result.outcome = true;
      }

      const value = item.editText !== undefined
        ? item.editText
        : item.text !== undefined
          ? item.text
          : item.value !== undefined
            ? item.value
            : item.contents !== undefined
              ? item.contents
              : item.content;
      const text = readText(value);
      if (text.length >= result.text.length) result.text = text;
      if (item.data !== undefined) absorb(item.data, depth + 1);
    };
    args.forEach(value => absorb(value, 0));
    return result;
  }

  _probeText(uuid) {
    const manager = this.manager;
    if (!manager) return '';
    const names = [
      'getTextEditValue', 'getTextEditContent', 'getTextEditText',
      'getCurrentTextEditValue', 'getEditText', 'getContent', 'getText', 'getValue'
    ];
    for (let i = 0; i < names.length; i++) {
      let fn;
      try { fn = manager[names[i]]; } catch (error) { fn = null; }
      if (typeof fn !== 'function') continue;
      try {
        const value = uuid ? fn.call(manager, uuid) : fn.call(manager);
        const text = readText(value);
        if (text) return text;
      } catch (error) {
        // Not every firmware exposes a read-back method.
      }
    }
    return '';
  }

  _handleFinished(args) {
    if (!this.pending) return;
    const result = this._parseResult(args);
    if (result.uuid && this.uuid && result.uuid !== this.uuid) return;
    if (!result.text) result.text = this._probeText(result.uuid || this.uuid);
    // Some firmware callbacks only return the text and omit editConfirmed.
    if (!result.confirmed && !result.canceled && result.text) {
      result.confirmed = true;
      result.outcome = true;
    }
    if (!result.outcome) return;

    const uuid = this.uuid;
    this.uuid = '';
    const confirmed = result.confirmed && !result.canceled;
    this._resolvePending({
      confirmed,
      text: confirmed ? result.text : ''
    });
    if (result.uuid || uuid) this._deferClose(result.uuid || uuid);
  }

  _closeUuid(uuid) {
    if (!uuid || !this.manager) return;
    try {
      this.manager.closeTextEdit(uuid);
    } catch (error) {
      logCleanupError(error);
    }
  }

  _deferClose(uuid) {
    if (!uuid) return;
    const entry = { uuid, timer: null };
    entry.timer = this._schedule(() => {
      this.deferredCloses = this.deferredCloses.filter(item => item !== entry);
      this._closeUuid(uuid);
    }, 60);
    this.deferredCloses.push(entry);
  }

  open(options) {
    const opts = options || {};
    this.page = opts.page || null;
    return new Promise(resolve => {
      let manager;
      try {
        manager = this._ensureManager();
      } catch (error) {
        resolve({ confirmed: false, text: '', error: 'IM_UNAVAILABLE' });
        return;
      }

      const previousUuid = this.uuid;
      this.uuid = '';
      this._resolvePending({ confirmed: false, text: '' });
      this._closeUuid(previousUuid);

      if (!this._subscribe(manager)) {
        resolve({ confirmed: false, text: '', error: 'IM_UNAVAILABLE' });
        return;
      }

      let uuid;
      try {
        const config = JSON.stringify({
          text: typeof opts.value === 'string' ? opts.value : '',
          placeholder: opts.placeholder || '请输入',
          maxlength: opts.maxlength || 200,
          autofocus: true
        });
        uuid = manager.startTextEdit(config);
      } catch (error) {
        resolve({ confirmed: false, text: '', error: 'IM_START_FAIL' });
        return;
      }
      if (uuid && typeof uuid === 'object') uuid = uuid.uuid || uuid.value || '';
      if (typeof uuid !== 'string' || !uuid) {
        resolve({ confirmed: false, text: '', error: 'IM_START_FAIL' });
        return;
      }

      this.uuid = uuid;
      this.pending = { resolve };
      this.watchdog = this._schedule(() => {
        if (!this.pending || this.uuid !== uuid) return;
        this.uuid = '';
        this._resolvePending({ confirmed: false, text: '', error: 'IM_TIMEOUT' });
        this._deferClose(uuid);
      }, 90000);
    });
  }

  dispose() {
    this._unsubscribe();
    const uuids = [];
    if (this.uuid) uuids.push(this.uuid);
    this.deferredCloses.forEach(entry => {
      this._clearTimer(entry.timer);
      if (entry.uuid && uuids.indexOf(entry.uuid) === -1) uuids.push(entry.uuid);
    });
    this.deferredCloses = [];
    this.uuid = '';
    this._resolvePending({ confirmed: false, text: '', canceled: true });
    uuids.forEach(uuid => this._closeUuid(uuid));
    this.page = null;
  }
}

export const input = new InputSession(globalModule);
