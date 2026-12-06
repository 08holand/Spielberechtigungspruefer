---
name: Production startup verification
description: Why publishing readiness requires a production-mode startup check in addition to the build.
---

Always test `npm start` after building before declaring this app ready to publish.

**Why:** The development server bypasses production-only routing. A successful build and working Preview previously concealed an Express 5 catch-all route error that crashed production at startup.

**How to apply:** Start production mode on a temporary port, verify the homepage, SPA fallback, and health endpoint return HTTP 200, then stop the temporary server.
