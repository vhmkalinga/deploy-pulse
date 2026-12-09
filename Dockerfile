FROM gcr.io/distroless/nodejs22-debian13:nonroot@sha256:df9874dc88ade797f8d64afe03815591fc71eb3d8d4a86bf2bda04275b21dab1

WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
# Distroless has no shell for mkdir, so copy in a directory the runtime user owns.
COPY --chown=65532:65532 docker/data /data

ENV NODE_ENV=production DATABASE_PATH=/data/deploy-pulse.db
USER 65532:65532
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3000/readyz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["--disable-warning=ExperimentalWarning", "src/server.js"]
