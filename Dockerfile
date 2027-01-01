# syntax=docker/dockerfile:1
# Pin the official multi-platform image index; update only after release validation.
FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY src/ src/
COPY scripts/build.js scripts/build.js
COPY web/ web/
RUN node scripts/build.js

FROM node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
COPY --from=build /app/dist/PayoutTrace.html PayoutTrace.html
COPY packaging/serve.mjs serve.mjs
COPY LICENSE LICENSE
LABEL org.opencontainers.image.title="PayoutTrace"
LABEL org.opencontainers.image.description="Read-only local delivery of PayoutTrace offline reconciliation app"
LABEL org.opencontainers.image.source="https://github.com/wauprianto/PayoutTrace"
LABEL org.opencontainers.image.licenses="MIT"
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e 'fetch("http://127.0.0.1:8080/health").then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))'
CMD ["node", "serve.mjs", "PayoutTrace.html"]
