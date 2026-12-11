# Credential Store v1

First native prototype for Bilibili credential storage.

## Security design

- AES-256-GCM encrypts the credential payload.
- PBKDF2-HMAC-SHA256 derives a 256-bit key from a user-supplied vault password (600,000 iterations).
- Each save generates a fresh 128-bit salt and 96-bit nonce.
- The authentication tag detects wrong passwords and modified ciphertext.
- Derived key material is cleansed after each operation.
- Writes use a temporary file, fsync, atomic rename, and mode 0600.
- The encrypted payload should be a small JSON object containing only required cookies. Never log credentials.

This is not hardware-backed security. Since the device runs the app as root, another root process can inspect process memory or replace the native library. This prototype protects a copied encrypted file when the vault password is not available; it does not protect a compromised running device.

## File format

Binary: magic (4 bytes), version (1 byte), salt (16 bytes), nonce (12 bytes), GCM tag (16 bytes), ciphertext.

## Build

The build workflow statically links the bundled OpenSSL 3.5.4 archive into the ARMv7 hard-float library, avoiding dependence on the device OpenSSL ABI.

Example:

    make CC=arm-linux-gnueabihf-gcc

Do not use a random host OpenSSL build. Match the device ABI, libc (glibc vs musl), ARM float ABI, and OpenSSL ABI.

## C API

- cs_store(path, password, data, data_len)
- cs_load(path, password, &data, &data_len)
- cs_delete(path)
- cs_free(data, data_len)

Passwords must be at least 8 bytes. The caller must clear its own password buffer. cs_load returns -3 for a wrong password or modified file.

## Integration status

The credential store is built as a standalone `libs/libjsapi_hypercredential.so` native JSAPI. The shared library exports the Falcon-required `custom_init_jsapis()` entry point, which registers the `hyperCredential` QuickJS C module. The login flow imports `hyperCredential` through `src/utils/credential.js`; it does not use Falcon Storage or an in-memory/plaintext fallback.

The JS API is asynchronous:

- `submit("store", password, jsonText)`
- `submit("load", password)`
- `submit("delete", "")`
- `poll(taskId)` returns null while pending, then `{ ok, error, data? }`

PBKDF2 and AES-GCM execute on a dedicated native worker thread. QuickJS only copies arguments, submits work, and polls completion. The queue is bounded to four outstanding tasks. The worker is joined by the shared-library destructor. The vault is stored at `/userdisk/hyperbili-pen.credentials`.

On every app launch the login page asks for the vault password. If no vault exists, the same password is used to encrypt the account after QR login. A wrong password or corrupt vault is reported explicitly; it is not treated as an empty account. If the native module is unavailable, login credential operations fail closed. This is not hardware-backed protection: a compromised/root device can inspect live process memory or replace the library.


## Falcon filesystem JSAPI

The standalone `libs/libjsapi_fs.so` exports Falcon's `custom_init_jsapis()` entry point and registers the QuickJS module `fs`. Build it for the pen with:

    bash native/build-fs-armv7.sh

The module exposes synchronous file operations:

- `appendFileSync(path, text)`
- `writeFileSync(path, text)`
- `readFileSync(path)` (UTF-8 text, maximum 16 MiB)
- `existsSync(path)`
- `mkdirSync(path, recursive)`
- `statSync(path)` (size, isFile, isDirectory)
- `renameSync(from, to)`
- `unlinkSync(path)`

Import it from the miniapp with `import('fs')`. File errors throw with the operation, path, errno, and system error text; they are not collapsed to a generic missing-file error.

`src/utils/logger.js` writes console output and appends persistent logs to `/userdisk/HyperBili_Data/app.log`. Writes are queued in order, the log rotates at 512 KiB to `app.log.1`, and common login secrets are redacted before persistence. Call `await logger.flush()` when a caller needs to wait for queued writes (for example, before exiting a diagnostic flow).

The native filesystem calls themselves are synchronous, so the logger defers them from the immediate logging call and keeps each append small. The FS module is packaged alongside `hyperCredential` by CI and the local install script.


## Native HTTP JSAPI

`libs/libjsapi_hyperhttp.so` registers the asynchronous QuickJS module `hyperHttp`.
It runs the system `curl` executable from native C using `fork/execvp` and an
argument vector; it does not invoke a shell or use the firmware `execShell` bridge.
The native transport uses a bounded queue of eight outstanding tasks and two worker
threads, so independent requests can progress concurrently without creating an
unbounded number of curl processes. Completed tasks that the JS caller abandoned
are reclaimed after 120 seconds. Requests have a 10-second connection timeout, a
25-second total timeout, and a 2 MiB response cap. Redirects are followed (up to
10 hops), with response headers captured per hop. The device image must provide
a `curl` executable in PATH.

JavaScript API:
- `submit(url, method, headerLines[], body?)` returns a task ID.
- `poll(taskId)` returns null while pending, then `{ ok, error, raw? }`.

Cross-domain QR login explicitly uses this module so it can inspect redirect
responses and separate Set-Cookie headers. QuickJS polls task completion rather
than waiting for the child process inline.
