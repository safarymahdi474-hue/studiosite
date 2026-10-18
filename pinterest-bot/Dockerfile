# Build context = repository root (set the service variable RAILWAY_DOCKERFILE_PATH=pinterest-bot/Dockerfile)
FROM mcr.microsoft.com/playwright:v1.49.0-noble
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY pinterest-bot/package.json ./
RUN npm install --omit=dev
COPY pinterest-bot/lib.mjs pinterest-bot/bot.mjs ./
COPY config/ideas-keywords.txt ./config/ideas-keywords.txt
CMD ["node", "bot.mjs"]
