---
name: Production startup verification
description: Why publishing readiness requires a production-mode startup check in addition to the build.
---

Always verify a clean lockfile installation, the build, and `npm start` before declaring this app ready to publish.

**Why:** The development server bypasses production-only routing. A successful build and working Preview previously concealed an Express 5 catch-all route error that crashed production at startup.

**How to apply:** Start production mode on a temporary port, verify the homepage, SPA fallback, and health endpoint return HTTP 200, then stop the temporary server.

Do not assume dependencies available in Preview will be present in the published runtime.

**Why:** A publishing attempt built successfully but crash-looped because its start command could not find `tsx`. The publishing ignore file excluded installed dependencies. A subsequent clean install also uncovered a security-policy block that the workspace's cached packages had concealed.

**How to apply:** Keep runtime dependencies in the published image, install from the lockfile during publishing, and validate a fresh install rather than relying only on existing workspace packages.
