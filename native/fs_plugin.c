#define _GNU_SOURCE
#include "quickjs.h"
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

extern void registerCModuleLoader(const char *, JSModuleDef *(*)(JSContext *, const char *));

static JSValue fs_error(JSContext *ctx, const char *op, const char *path) {
  return JS_ThrowInternalError(ctx, "fs.%s(%s) failed: errno=%d (%s)",
                              op, path ? path : "", errno, strerror(errno));
}

static const char *arg_path(JSContext *ctx, int argc, JSValueConst *argv,
                            const char *method) {
  if (argc < 1 || !JS_IsString(argv[0])) {
    JS_ThrowTypeError(ctx, "fs.%s(path, ...): path must be a string", method);
    return NULL;
  }
  return JS_ToCString(ctx, argv[0]);
}

static JSValue write_file(JSContext *ctx, int argc, JSValueConst *argv,
                          const char *method, const char *mode) {
  const char *path = arg_path(ctx, argc, argv, method);
  const char *data;
  size_t len;
  FILE *fp;
  if (!path) return JS_EXCEPTION;
  if (argc < 2 || !JS_IsString(argv[1])) {
    JS_FreeCString(ctx, path);
    return JS_ThrowTypeError(ctx, "fs.%s(path, data): data must be a string", method);
  }
  data = JS_ToCStringLen(ctx, &len, argv[1]);
  if (!data) { JS_FreeCString(ctx, path); return JS_EXCEPTION; }
  fp = fopen(path, mode);
  if (!fp) {
    JSValue err = fs_error(ctx, method, path);
    JS_FreeCString(ctx, data); JS_FreeCString(ctx, path);
    return err;
  }
  if (len && fwrite(data, 1, len, fp) != len) {
    int saved = errno ? errno : EIO;
    fclose(fp); errno = saved;
    JSValue err = fs_error(ctx, method, path);
    JS_FreeCString(ctx, data); JS_FreeCString(ctx, path);
    return err;
  }
  if (fclose(fp) != 0) {
    JSValue err = fs_error(ctx, method, path);
    JS_FreeCString(ctx, data); JS_FreeCString(ctx, path);
    return err;
  }
  JS_FreeCString(ctx, data); JS_FreeCString(ctx, path);
  return JS_UNDEFINED;
}

static JSValue js_append_file(JSContext *ctx, JSValueConst this_val,
                              int argc, JSValueConst *argv) {
  (void)this_val; return write_file(ctx, argc, argv, "appendFileSync", "ab");
}
static JSValue js_write_file(JSContext *ctx, JSValueConst this_val,
                              int argc, JSValueConst *argv) {
  (void)this_val; return write_file(ctx, argc, argv, "writeFileSync", "wb");
}

static JSValue js_read_file(JSContext *ctx, JSValueConst this_val,
                            int argc, JSValueConst *argv) {
  const char *path = arg_path(ctx, argc, argv, "readFileSync");
  FILE *fp; long size; char *buf; size_t got;
  JSValue result;
  (void)this_val;
  if (!path) return JS_EXCEPTION;
  fp = fopen(path, "rb");
  if (!fp) { JSValue err = fs_error(ctx, "readFileSync", path); JS_FreeCString(ctx, path); return err; }
  if (fseek(fp, 0, SEEK_END) != 0 || (size = ftell(fp)) < 0 || size > 16 * 1024 * 1024 ||
      fseek(fp, 0, SEEK_SET) != 0) {
    int saved = errno ? errno : EFBIG;
    fclose(fp); errno = saved;
    JSValue err = fs_error(ctx, "readFileSync", path); JS_FreeCString(ctx, path); return err;
  }
  buf = malloc((size_t)size + 1);
  if (!buf) { fclose(fp); JS_FreeCString(ctx, path); return JS_ThrowOutOfMemory(ctx); }
  got = fread(buf, 1, (size_t)size, fp);
  if (got != (size_t)size) {
    int saved = errno ? errno : EIO;
    free(buf); fclose(fp); errno = saved;
    JSValue err = fs_error(ctx, "readFileSync", path); JS_FreeCString(ctx, path); return err;
  }
  fclose(fp); buf[size] = '\0';
  result = JS_NewStringLen(ctx, buf, (size_t)size);
  free(buf); JS_FreeCString(ctx, path);
  return result;
}

static JSValue js_exists(JSContext *ctx, JSValueConst this_val,
                        int argc, JSValueConst *argv) {
  const char *path = arg_path(ctx, argc, argv, "existsSync");
  struct stat st; int rc;
  (void)this_val;
  if (!path) return JS_EXCEPTION;
  rc = stat(path, &st);
  JS_FreeCString(ctx, path);
  if (rc == 0) return JS_TRUE;
  if (errno == ENOENT || errno == ENOTDIR) return JS_FALSE;
  return JS_ThrowInternalError(ctx, "fs.existsSync failed: errno=%d (%s)", errno, strerror(errno));
}

static int mkdir_one(const char *path) {
  struct stat st;
  if (mkdir(path, 0755) == 0) return 0;
  if (errno != EEXIST) return -1;
  if (stat(path, &st) == 0 && S_ISDIR(st.st_mode)) return 0;
  errno = ENOTDIR;
  return -1;
}
static JSValue js_mkdir(JSContext *ctx, JSValueConst this_val,
                        int argc, JSValueConst *argv) {
  const char *path = arg_path(ctx, argc, argv, "mkdirSync");
  int recursive = argc > 1 && JS_ToBool(ctx, argv[1]);
  char *copy, *p; JSValue result = JS_UNDEFINED;
  (void)this_val;
  if (!path) return JS_EXCEPTION;
  if (!recursive) {
    if (mkdir(path, 0755) != 0) result = fs_error(ctx, "mkdirSync", path);
    JS_FreeCString(ctx, path); return result;
  }
  copy = strdup(path);
  if (!copy) { JS_FreeCString(ctx, path); return JS_ThrowOutOfMemory(ctx); }
  for (p = copy + (copy[0] == '/'); ; ++p) {
    if (*p == '/' || *p == '\0') {
      char saved = *p; *p = '\0';
      if (*copy && mkdir_one(copy) != 0) { errno = errno; result = fs_error(ctx, "mkdirSync", path); *p = saved; break; }
      *p = saved;
      if (!saved) break;
    }
  }
  free(copy); JS_FreeCString(ctx, path); return result;
}

static JSValue js_stat(JSContext *ctx, JSValueConst this_val,
                      int argc, JSValueConst *argv) {
  const char *path = arg_path(ctx, argc, argv, "statSync");
  struct stat st; JSValue obj;
  (void)this_val;
  if (!path) return JS_EXCEPTION;
  if (stat(path, &st) != 0) { JSValue err = fs_error(ctx, "statSync", path); JS_FreeCString(ctx, path); return err; }
  JS_FreeCString(ctx, path);
  obj = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, obj, "size", JS_NewInt64(ctx, (int64_t)st.st_size));
  JS_SetPropertyStr(ctx, obj, "isFile", JS_NewBool(ctx, S_ISREG(st.st_mode)));
  JS_SetPropertyStr(ctx, obj, "isDirectory", JS_NewBool(ctx, S_ISDIR(st.st_mode)));
  return obj;
}
static JSValue js_rename(JSContext *ctx, JSValueConst this_val,
                         int argc, JSValueConst *argv) {
  const char *from, *to; JSValue result = JS_UNDEFINED;
  (void)this_val;
  if (argc < 2 || !JS_IsString(argv[0]) || !JS_IsString(argv[1]))
    return JS_ThrowTypeError(ctx, "fs.renameSync(from, to): paths must be strings");
  from = JS_ToCString(ctx, argv[0]); to = JS_ToCString(ctx, argv[1]);
  if (!from || !to) { if(from)JS_FreeCString(ctx,from); if(to)JS_FreeCString(ctx,to); return JS_EXCEPTION; }
  if (rename(from, to) != 0) result = fs_error(ctx, "renameSync", from);
  JS_FreeCString(ctx, from); JS_FreeCString(ctx, to); return result;
}
static JSValue js_unlink(JSContext *ctx, JSValueConst this_val,
                         int argc, JSValueConst *argv) {
  const char *path = arg_path(ctx, argc, argv, "unlinkSync");
  JSValue result = JS_UNDEFINED;
  (void)this_val;
  if (!path) return JS_EXCEPTION;
  if (unlink(path) != 0) result = fs_error(ctx, "unlinkSync", path);
  JS_FreeCString(ctx, path); return result;
}

static int module_init(JSContext *ctx, JSModuleDef *m) {
  JSValue api = JS_NewObject(ctx);
  if (JS_IsException(api)) return -1;
#define ADD_FN(name, fn, argc) JS_SetPropertyStr(ctx, api, name, JS_NewCFunction(ctx, fn, name, argc))
  ADD_FN("appendFileSync", js_append_file, 2);
  ADD_FN("writeFileSync", js_write_file, 2);
  ADD_FN("readFileSync", js_read_file, 1);
  ADD_FN("existsSync", js_exists, 1);
  ADD_FN("mkdirSync", js_mkdir, 2);
  ADD_FN("statSync", js_stat, 1);
  ADD_FN("renameSync", js_rename, 2);
  ADD_FN("unlinkSync", js_unlink, 1);
#undef ADD_FN
  JS_SetModuleExport(ctx, m, "default", api);
  return 0;
}
static JSModuleDef *module_load(JSContext *ctx, const char *name) {
  JSModuleDef *m = JS_NewCModule(ctx, name, module_init);
  if (!m) return NULL;
  if (JS_AddModuleExport(ctx, m, "default") < 0) return NULL;
  return m;
}
__attribute__((visibility("default"))) void custom_init_jsapis(void) {
  registerCModuleLoader("fs", module_load);
}
