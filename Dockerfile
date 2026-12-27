FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node server.js package.json ./
COPY --chown=node:node public public
COPY --chown=node:node examples examples
COPY --chown=node:node scripts scripts
RUN mkdir data && chown node:node data
USER node
ENV HOST=0.0.0.0
EXPOSE 8182
CMD ["node", "server.js"]
