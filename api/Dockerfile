# The /processos receiver. No dependencies and no build step: Node 24 runs the TypeScript directly
# (type stripping), so the sources below are the whole image.
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY . .
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --start-period=3s \
  CMD wget -q -O /dev/null http://127.0.0.1:3001/api/health || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "main.ts"]
