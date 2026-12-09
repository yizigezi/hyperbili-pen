# Embedded CA bundle

The native HTTP JSAPI embeds a pinned Mozilla-derived public CA bundle into
`libjsapi_hyperhttp.so`. At request time, the C worker writes the embedded PEM
to a private temporary file and passes that path to the system `curl` using
`--cacert`. The temporary file is removed after the request. This avoids
relying on the X5 firmware having a populated `/etc/ssl/certs` directory.

- Upstream source: Composer CA Bundle's `res/cacert.pem` at commit `024ad1476500f7593a6c08061b1273fd44f35158`
- Bundle date: 2026-10-20
- Git blob object ID: `c5818b24d021b6244cdc0ee865f997acd627f4fc`
- License: Mozilla Public License 2.0 (MPL-2.0), inherited from Mozilla's
  certificate source.
- Approximate payload: 195 KB PEM; final shared-library size increase is
  expected to be around 0.2 MB, depending on compiler/linker output.

The ARMv7 build downloads the pinned bundle, verifies its Git blob object ID,
and generates a temporary C header. The generated header is removed after the
native module is built and is not committed to the repository.

TLS peer and hostname verification remain enabled. Certificate verification
is never disabled, and no system CA path is required.

The bundle can become outdated over time; update it intentionally with a
reviewed upstream version and matching object ID as part of a future build.
